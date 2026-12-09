import type {
  BusinessId,
  DB,
  KnowledgeWarningId,
  SelectKnowledgeCheck,
} from "@tuntas/db";
import { Result } from "better-result";
import { createRequestLogger } from "evlog";
import type { RequestLogger } from "evlog";

import type { Executor, Transaction } from "../../shared/database.ts";
import { startWorker } from "../../shared/worker.ts";
import type { WorkerOptions } from "../../shared/worker.ts";
import { noUsage } from "../agent-runs/model.ts";
import type { AgentModel, ModelUsage } from "../agent-runs/model.ts";
import {
  buildKnowledgeCheckPrompt,
  findKnowledgeWarnings,
} from "./check-model.ts";
import {
  keptDismissals,
  nextCheckDelayMs,
  resolveWarnings,
  warningsToRaise,
} from "./check-policy.ts";
import type { FoundWarning } from "./check-policy.ts";
import {
  claimCheck,
  dismissWarning,
  failInterruptedChecks,
  finishCheck,
  hasPendingCheck,
  knowledgeUpdatedAt,
  latestCheck,
  listDismissedWarnings,
  listOpenWarnings,
  lockDueCheck,
  replaceWarnings,
  retryCheck,
  scheduleKnowledgeChecks,
} from "./check-repository.ts";
import type { CheckRecord } from "./check-repository.ts";
import { KnowledgeWarningNotFound } from "./errors.ts";
import { loadKnowledge } from "./service.ts";

export interface KnowledgeCheckSettings {
  timeoutMs: number;
  retryDelaysMs: readonly number[];
}

export interface KnowledgeCheckDeps {
  db: DB;
  model: AgentModel;
  settings: KnowledgeCheckSettings;
  now?: () => Date;
}

export type KnowledgeCheckOutcome =
  | "not_due"
  | "succeeded"
  | "retrying"
  | "failed"
  | "interrupted";

const storeWarnings = async (
  tx: Transaction,
  check: SelectKnowledgeCheck,
  found: FoundWarning[]
) => {
  const updatedAt = await knowledgeUpdatedAt(tx, check.businessId);

  const kept = keptDismissals(
    await listDismissedWarnings(tx, check.businessId),
    updatedAt
  );

  const raised = warningsToRaise(found, kept, updatedAt);

  await replaceWarnings(
    tx,
    check.businessId,
    kept.map(({ id }) => id),
    raised.map((warning) => ({
      ...warning,
      businessId: check.businessId,
      knowledgeCheckId: check.id,
    }))
  );

  return raised.length;
};

const recordFailure = async (
  tx: Transaction,
  check: SelectKnowledgeCheck,
  record: CheckRecord,
  retryDelaysMs: readonly number[]
): Promise<KnowledgeCheckOutcome> => {
  const delayMs = nextCheckDelayMs(retryDelaysMs, check.attempts);

  if (delayMs === null || (await hasPendingCheck(tx, check.businessId))) {
    await finishCheck(tx, check.id, "failed", record);

    return "failed";
  }

  await retryCheck(tx, check.id, delayMs, record);

  return "retrying";
};

const checkRecord = (
  { model, inputTokens, outputTokens, costUsd }: ModelUsage,
  error: string | null
): CheckRecord => ({ model, inputTokens, outputTokens, costUsd, error });

const execute = async (
  deps: KnowledgeCheckDeps,
  check: SelectKnowledgeCheck,
  businessName: string,
  signal: AbortSignal,
  log: RequestLogger
): Promise<KnowledgeCheckOutcome> => {
  const knowledge = await loadKnowledge(deps.db, check.businessId);

  log.set({
    knowledgeCheck: {
      documents: knowledge.documents.length,
      qaEntries: knowledge.qaEntries.length,
    },
  });

  if (knowledge.documents.length === 0 && knowledge.qaEntries.length === 0) {
    await deps.db.transaction(async (tx) => {
      await storeWarnings(tx, check, []);
      await finishCheck(tx, check.id, "succeeded", {
        model: null,
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
        error: null,
      });
    });

    return "succeeded";
  }

  const startedAt = performance.now();

  const answer = await findKnowledgeWarnings(
    deps.model,
    buildKnowledgeCheckPrompt(
      businessName,
      knowledge,
      deps.now?.() ?? new Date()
    ),
    signal,
    deps.settings.timeoutMs
  );

  if (signal.aborted) {
    return "interrupted";
  }

  log.set({
    knowledgeCheck: { durationMs: Math.round(performance.now() - startedAt) },
  });

  if (answer.isErr()) {
    log.set({ knowledgeCheck: { error: answer.error._tag } });

    return await deps.db.transaction(
      async (tx) =>
        await recordFailure(
          tx,
          check,
          checkRecord(
            answer.error.usage ?? noUsage(deps.model.modelId),
            `${answer.error._tag}: ${answer.error.message}`
          ),
          deps.settings.retryDelaysMs
        )
    );
  }

  const found = resolveWarnings(knowledge, answer.value.warnings);

  const raised = await deps.db.transaction(async (tx) => {
    const count = await storeWarnings(tx, check, found);
    await finishCheck(
      tx,
      check.id,
      "succeeded",
      checkRecord(answer.value.usage, null)
    );

    return count;
  });

  log.set({
    knowledgeCheck: {
      model: answer.value.usage.model,
      inputTokens: answer.value.usage.inputTokens,
      outputTokens: answer.value.usage.outputTokens,
      costUsd: answer.value.usage.costUsd,
      warningsFound: answer.value.warnings.length,
      warningsRaised: raised,
    },
  });

  return "succeeded";
};

const withCheckEvent = async (
  check: SelectKnowledgeCheck,
  work: (log: RequestLogger) => Promise<KnowledgeCheckOutcome>
) => {
  const log = createRequestLogger({ operation: "knowledge_check" });

  log.set({
    knowledgeCheck: { id: check.id, attempt: check.attempts },
    business: { id: check.businessId },
  });

  try {
    const outcome = await work(log);

    log.set({ knowledgeCheck: { outcome } });

    if (outcome === "retrying" || outcome === "failed") {
      log.warn("the knowledge check failed");
    }

    return outcome;
  } catch (error) {
    log.error(
      error instanceof Error ? error : new Error("Knowledge check crashed")
    );
    throw error;
  } finally {
    log.emit();
  }
};

const runDueCheck = async (
  deps: KnowledgeCheckDeps,
  businessId: BusinessId | undefined,
  signal: AbortSignal
): Promise<KnowledgeCheckOutcome> => {
  const claimed = await deps.db.transaction(async (tx) => {
    const due = await lockDueCheck(tx, businessId);

    if (due === undefined) {
      return null;
    }

    const business = await tx.query.businessesTable.findFirst({
      columns: { name: true },
      where: { id: due.businessId },
    });

    return {
      check: await claimCheck(tx, due.id),
      businessName: business?.name ?? "",
    };
  });

  if (claimed === null) {
    return "not_due";
  }

  return await withCheckEvent(
    claimed.check,
    async (log) =>
      await execute(deps, claimed.check, claimed.businessName, signal, log)
  );
};

export const runNextKnowledgeCheck = async (
  deps: KnowledgeCheckDeps,
  signal: AbortSignal
) => await runDueCheck(deps, undefined, signal);

export const runKnowledgeCheck = async (
  deps: KnowledgeCheckDeps,
  businessId: BusinessId,
  signal: AbortSignal
) => await runDueCheck(deps, businessId, signal);

export const requeueInterruptedChecks = async (db: DB) => {
  const interrupted = await failInterruptedChecks(db);

  await scheduleKnowledgeChecks(
    db,
    [...new Set(interrupted.map(({ businessId }) => businessId))],
    0
  );
};

export const startKnowledgeCheckWorker = async (
  deps: KnowledgeCheckDeps,
  options: Omit<WorkerOptions, "name">,
  shutdown: AbortSignal
) => {
  await requeueInterruptedChecks(deps.db);

  return startWorker(
    async (signal) => (await runNextKnowledgeCheck(deps, signal)) !== "not_due",
    { ...options, name: "knowledge_check" },
    shutdown
  );
};

export const knowledgeHealth = async (db: Executor, businessId: BusinessId) => {
  const check = await latestCheck(db, businessId);

  return {
    check:
      check === undefined
        ? null
        : { status: check.status, finishedAt: check.finishedAt },
    warnings: await listOpenWarnings(db, businessId),
  };
};

export const dismissKnowledgeWarning = async (
  db: Executor,
  businessId: BusinessId,
  warningId: KnowledgeWarningId,
  dismissedBy: string
) => {
  const dismissed = await dismissWarning(
    db,
    businessId,
    warningId,
    dismissedBy
  );

  return dismissed === undefined
    ? Result.err(
        new KnowledgeWarningNotFound({
          message: `No open Knowledge warning ${warningId}`,
        })
      )
    : Result.ok(dismissed);
};
