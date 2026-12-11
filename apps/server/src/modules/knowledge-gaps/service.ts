import type {
  BusinessId,
  DB,
  KnowledgeGapSuggestionId,
  QaEntryId,
} from "@tuntas/db";
import { Result } from "better-result";

import type { Executor, Transaction } from "../../shared/database.ts";
import type { DecideError } from "../agent-runs/errors.ts";
import { noUsage } from "../agent-runs/model.ts";
import type { AgentModel, ModelUsage } from "../agent-runs/model.ts";
import {
  KnowledgeGapsRunning,
  KnowledgeGapSuggestionNotFound,
} from "./errors.ts";
import { buildKnowledgeGapPrompt, groupTickets } from "./model.ts";
import {
  hasNewTickets,
  KNOWLEDGE_GAP_TIMEOUT_MS,
  labelTickets,
  resolveGroups,
  suggestionsToRaise,
  toSuggestions,
  windowStart,
} from "./policy.ts";
import {
  dismissSuggestion,
  failStaleRuns,
  finishRun,
  lastSucceededRun,
  latestRun,
  listHandledTicketIds,
  listMissingKnowledgeTickets,
  listOpenSuggestionTickets,
  listOperatorReplies,
  lockOpenSuggestion,
  markSuggestionSaved,
  replaceOpenSuggestions,
  startRun,
} from "./repository.ts";
import type { RunRecord } from "./repository.ts";

export interface KnowledgeGapDeps {
  db: DB;
  model: AgentModel;
  timeoutMs?: number;
  now?: () => Date;
}

export type KnowledgeGapFinding =
  | { outcome: "nothing_new"; tickets: number }
  | {
      outcome: "grouped";
      tickets: number;
      groupsFound: number;
      suggestionsRaised: number;
      usage: ModelUsage;
    };

const runRecord = (
  { model, inputTokens, outputTokens, costUsd }: ModelUsage,
  error: string | null
): RunRecord => ({ model, inputTokens, outputTokens, costUsd, error });

export const findKnowledgeGaps = async (
  deps: KnowledgeGapDeps,
  business: { id: BusinessId; name: string },
  signal: AbortSignal
): Promise<Result<KnowledgeGapFinding, KnowledgeGapsRunning | DecideError>> => {
  const now = deps.now?.() ?? new Date();
  const timeoutMs = deps.timeoutMs ?? KNOWLEDGE_GAP_TIMEOUT_MS;

  await failStaleRuns(
    deps.db,
    business.id,
    new Date(now.getTime() - timeoutMs)
  );

  const rows = await listMissingKnowledgeTickets(
    deps.db,
    business.id,
    windowStart(now)
  );

  const tickets = labelTickets(
    rows.toReversed().map(({ id, createdAt, handoffSummary }) => ({
      id,
      createdAt,
      customerWants: handoffSummary.customerWants,
      escalationReason: handoffSummary.escalationReason,
    }))
  );

  const lastGrouped = await lastSucceededRun(deps.db, business.id);

  if (
    !hasNewTickets(
      tickets,
      await listHandledTicketIds(deps.db, business.id),
      lastGrouped?.startedAt ?? null
    )
  ) {
    return Result.ok({ outcome: "nothing_new", tickets: tickets.length });
  }

  const run = await startRun(deps.db, business.id, tickets.length);

  if (run === undefined) {
    return Result.err(
      new KnowledgeGapsRunning({
        message: `Knowledge gaps of ${business.id} are already being grouped`,
      })
    );
  }

  const answer = await groupTickets(
    deps.model,
    buildKnowledgeGapPrompt(business.name, tickets),
    signal,
    timeoutMs
  );

  if (answer.isErr()) {
    await finishRun(
      deps.db,
      run.id,
      "failed",
      runRecord(
        answer.error.usage ?? noUsage(deps.model.modelId),
        `${answer.error._tag}: ${answer.error.message}`
      )
    );

    return Result.err(answer.error);
  }

  const found = resolveGroups(tickets, answer.value.groups);

  const raised = await deps.db.transaction(async (tx) => {
    const toRaise = suggestionsToRaise(
      found,
      await listHandledTicketIds(tx, business.id)
    );

    await replaceOpenSuggestions(tx, business.id, run.id, toRaise);
    await finishRun(
      tx,
      run.id,
      "succeeded",
      runRecord(answer.value.usage, null)
    );

    return toRaise.length;
  });

  return Result.ok({
    outcome: "grouped",
    tickets: tickets.length,
    groupsFound: found.length,
    suggestionsRaised: raised,
    usage: answer.value.usage,
  });
};

export const listKnowledgeGaps = async (
  db: Executor,
  businessId: BusinessId
) => {
  const rows = await listOpenSuggestionTickets(db, businessId);

  const replies = await listOperatorReplies(db, businessId, [
    ...new Set(rows.map(({ conversationId }) => conversationId)),
  ]);

  const run = await latestRun(db, businessId);

  return {
    run:
      run === undefined
        ? null
        : {
            status: run.status,
            startedAt: run.startedAt,
            finishedAt: run.finishedAt,
          },
    suggestions: toSuggestions(rows, replies),
  };
};

export const dismissKnowledgeGapSuggestion = async (
  db: Executor,
  businessId: BusinessId,
  suggestionId: KnowledgeGapSuggestionId,
  dismissedBy: string
) => {
  const dismissed = await dismissSuggestion(
    db,
    businessId,
    suggestionId,
    dismissedBy
  );

  return dismissed === undefined
    ? Result.err(suggestionNotFound(suggestionId))
    : Result.ok(dismissed);
};

const suggestionNotFound = (suggestionId: KnowledgeGapSuggestionId) =>
  new KnowledgeGapSuggestionNotFound({
    message: `No open Knowledge gap suggestion ${suggestionId}`,
  });

export const lockKnowledgeGapSuggestion = async (
  tx: Transaction,
  businessId: BusinessId,
  suggestionId: KnowledgeGapSuggestionId
) =>
  (await lockOpenSuggestion(tx, businessId, suggestionId)) === undefined
    ? Result.err(suggestionNotFound(suggestionId))
    : Result.ok(suggestionId);

export const answerKnowledgeGapSuggestion = async (
  tx: Transaction,
  suggestionId: KnowledgeGapSuggestionId,
  qaEntryId: QaEntryId
) => {
  await markSuggestionSaved(tx, suggestionId, qaEntryId);
};
