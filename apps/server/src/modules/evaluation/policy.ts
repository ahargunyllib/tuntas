import type { BusinessId } from "@tuntas/db";
import { factPattern } from "@tuntas/simulation/schema";
import type { Fact, TestScenario } from "@tuntas/simulation/schema";

import type { AgentDecision } from "../agent-runs/policy.ts";
import type {
  EvaluationReport,
  ScenarioResult,
  ScenarioRun,
} from "./report.ts";

const states = (fact: Fact, text: string) =>
  fact.matchesAny.some((source) => factPattern(source).test(text));

export const checkDecision = (
  expected: TestScenario["expected"],
  decision: AgentDecision
): string[] => {
  if (decision.action !== expected.decision) {
    return [`Expected ${expected.decision}, got ${decision.action}`];
  }

  const missing =
    expected.decision === "reply"
      ? expected.mustState.flatMap((fact) =>
          states(fact, decision.message) ? [] : [`Missing: ${fact.fact}`]
        )
      : [];

  const miscategorized =
    expected.decision === "escalate" &&
    decision.action === "escalate" &&
    decision.handoff.category !== expected.category
      ? [
          `Expected category ${expected.category}, got ${decision.handoff.category}`,
        ]
      : [];

  const stated = expected.mustNotState.flatMap((fact) =>
    states(fact, decision.message) ? [`Stated: ${fact.fact}`] : []
  );

  return [...missing, ...miscategorized, ...stated];
};

const percentile = (sorted: number[], share: number) =>
  sorted.length === 0
    ? null
    : (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ??
      null);

const tally = (results: ScenarioResult[]) => {
  const runs = results.flatMap(({ runs: scenarioRuns }) => scenarioRuns);

  const durations = runs
    .map(({ durationMs }) => durationMs)
    .toSorted((a, b) => a - b);

  return {
    scenarios: results.length,
    passed: results.filter(({ passed }) => passed).length,
    costUsd: runs.reduce((sum, { costUsd }) => sum + (costUsd ?? 0), 0),
    medianDurationMs: percentile(durations, 0.5),
    p95DurationMs: percentile(durations, 0.95),
  };
};

export interface ScenarioUnderTest {
  businessId: BusinessId;
  businessName: string;
  scenario: TestScenario;
}

export const scenarioResult = (
  { businessId, businessName, scenario }: ScenarioUnderTest,
  runs: ScenarioRun[]
): ScenarioResult => {
  const passedRuns = runs.filter(({ passed }) => passed).length;

  return {
    businessId,
    businessName,
    scenarioId: scenario.id,
    title: scenario.title,
    covers: scenario.covers,
    expectedDecision: scenario.expected.decision,
    passed: runs.length > 0 && passedRuns === runs.length,
    passedRuns,
    runs,
  };
};

export interface EvaluationRun {
  startedAt: Date;
  model: string;
  repeat: number;
}

export const summarize = (
  { startedAt, model, repeat }: EvaluationRun,
  results: ScenarioResult[]
): EvaluationReport => {
  const businessIds = [...new Set(results.map(({ businessId }) => businessId))];

  return {
    startedAt: startedAt.toISOString(),
    model,
    repeat,
    total: tally(results),
    businesses: businessIds.map((businessId) => {
      const ofBusiness = results.filter(
        (result) => result.businessId === businessId
      );

      return {
        businessId,
        businessName: ofBusiness[0]?.businessName ?? businessId,
        ...tally(ofBusiness),
      };
    }),
    scenarios: results,
  };
};

export interface ScenarioChange {
  businessName: string;
  scenarioId: string;
  before: ScenarioResult | undefined;
  after: ScenarioResult;
}

const scenarioKey = ({ businessId, scenarioId }: ScenarioResult) =>
  `${businessId}/${scenarioId}`;

const passRate = ({ passedRuns, runs }: ScenarioResult) =>
  runs.length === 0 ? 0 : passedRuns / runs.length;

export const compareReports = (
  previous: EvaluationReport,
  current: EvaluationReport
): ScenarioChange[] => {
  const before = new Map(
    previous.scenarios.map((result) => [scenarioKey(result), result])
  );

  return current.scenarios.flatMap((after) => {
    const earlier = before.get(scenarioKey(after));

    return earlier !== undefined &&
      earlier.passed === after.passed &&
      passRate(earlier) === passRate(after)
      ? []
      : [
          {
            businessName: after.businessName,
            scenarioId: after.scenarioId,
            before: earlier,
            after,
          },
        ];
  });
};
