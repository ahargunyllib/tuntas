import { businessesTable } from "@tuntas/db";
import type { DB } from "@tuntas/db";
import type { SimulatedBusiness } from "@tuntas/simulation";
import { Result } from "better-result";
import { inArray } from "drizzle-orm";

import type { AgentModel } from "../agent-runs/model.ts";
import { decideAsBusiness } from "../agent-runs/service.ts";
import type { ToolAccess } from "../tools/service.ts";
import { SimulatedBusinessesNotSeeded } from "./errors.ts";
import { checkDecision, scenarioResult, summarize } from "./policy.ts";
import type { ScenarioUnderTest } from "./policy.ts";
import type { EvaluationReport, ScenarioRun } from "./report.ts";

export interface EvaluationOptions {
  repeat: number;
  concurrency: number;
  maxCostUsd: number;
}

export interface EvaluationDeps {
  db: DB;
  model: AgentModel;
  tools: ToolAccess;
}

const runScenario = async (
  { db, model, tools }: EvaluationDeps,
  { businessId, scenario }: ScenarioUnderTest,
  signal: AbortSignal
): Promise<ScenarioRun> => {
  const startedAt = performance.now();

  const answer = await decideAsBusiness(
    db,
    model,
    tools,
    {
      businessId,
      verifiedCustomerRef: scenario.verifiedAs,
      messages: scenario.messages,
    },
    signal
  );

  const durationMs = Math.round(performance.now() - startedAt);

  if (answer.isErr()) {
    const usage =
      answer.error._tag === "BusinessNotFound" ? null : answer.error.usage;

    return {
      passed: false,
      decision: null,
      category: null,
      message: null,
      failures: [`${answer.error._tag}: ${answer.error.message}`],
      costUsd: usage?.costUsd ?? null,
      inputTokens: usage?.inputTokens ?? null,
      outputTokens: usage?.outputTokens ?? null,
      cacheReadTokens: usage?.cacheReadTokens ?? null,
      cacheWriteTokens: usage?.cacheWriteTokens ?? null,
      durationMs,
    };
  }

  const { decision, usage } = answer.value;
  const failures = checkDecision(scenario.expected, decision);

  return {
    passed: failures.length === 0,
    decision: decision.action,
    category: decision.action === "escalate" ? decision.handoff.category : null,
    message: decision.message,
    failures,
    costUsd: usage.costUsd,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
    cacheWriteTokens: usage.cacheWriteTokens,
    durationMs,
  };
};

const notRun = (maxCostUsd: number): ScenarioRun => ({
  passed: false,
  decision: null,
  category: null,
  message: null,
  failures: [`Not run: the evaluation reached its $${maxCostUsd} cost limit`],
  costUsd: null,
  inputTokens: null,
  outputTokens: null,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  durationMs: 0,
});

const inLanes = async <T>(
  tasks: (() => Promise<T>)[],
  concurrency: number
): Promise<T[]> => {
  const results: T[] = [];
  const queue = tasks.entries();

  const lane = async (): Promise<void> => {
    const next = queue.next();

    if (next.done === true) {
      return;
    }

    const [index, task] = next.value;
    results[index] = await task();
    await lane();
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, tasks.length) }, lane)
  );

  return results;
};

const findMissing = async (db: DB, businesses: SimulatedBusiness[]) => {
  const seeded = await db
    .select({ id: businessesTable.id })
    .from(businessesTable)
    .where(
      inArray(
        businessesTable.id,
        businesses.map(({ id }) => id)
      )
    );

  const seededIds = new Set(seeded.map(({ id }) => id));

  return businesses.filter(({ id }) => !seededIds.has(id));
};

export const evaluateScenarios = async (
  deps: EvaluationDeps,
  businesses: SimulatedBusiness[],
  { repeat, concurrency, maxCostUsd }: EvaluationOptions,
  signal: AbortSignal
): Promise<Result<EvaluationReport, SimulatedBusinessesNotSeeded>> => {
  const missing = await findMissing(deps.db, businesses);

  if (missing.length > 0) {
    return Result.err(
      new SimulatedBusinessesNotSeeded({
        message: "Some Simulated Businesses are not in the database",
        missing: missing.map(({ name }) => name),
      })
    );
  }

  const startedAt = new Date();

  const underTest = businesses.flatMap((business) =>
    business.scenarios.map((scenario) => ({
      businessId: business.id,
      businessName: business.name,
      scenario,
    }))
  );

  let spentUsd = 0;

  const runWithinCost = async (scenario: ScenarioUnderTest) => {
    if (spentUsd >= maxCostUsd) {
      return notRun(maxCostUsd);
    }

    const run = await runScenario(deps, scenario, signal);
    spentUsd += run.costUsd ?? 0;

    return run;
  };

  const runs = await inLanes(
    underTest.flatMap((scenario) =>
      Array.from(
        { length: repeat },
        () => async () => await runWithinCost(scenario)
      )
    ),
    concurrency
  );

  const results = underTest.map((scenario, index) =>
    scenarioResult(scenario, runs.slice(index * repeat, (index + 1) * repeat))
  );

  return Result.ok(
    summarize({ startedAt, model: deps.model.modelId, repeat }, results)
  );
};
