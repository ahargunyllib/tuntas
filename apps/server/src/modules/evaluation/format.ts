import type { ScenarioChange } from "./policy.ts";
import type { EvaluationReport, ScenarioResult } from "./report.ts";

const MS_PER_SECOND = 1000;

const seconds = (ms: number | null) =>
  ms === null ? "-" : `${(ms / MS_PER_SECOND).toFixed(1)} s`;

const usd = (amount: number) => `$${amount.toFixed(4)}`;

const runsPassed = ({ passedRuns, runs }: ScenarioResult) =>
  `${passedRuns}/${runs.length}`;

const oneLine = (text: string) => text.replaceAll(/\s+/gu, " ").trim();

const firstFailures = (result: ScenarioResult) =>
  [
    ...new Set(result.runs.flatMap(({ failures }) => failures.map(oneLine))),
  ].join("; ");

export const formatReport = (report: EvaluationReport) => {
  const lines = [
    `Model ${report.model}, ${report.repeat} run(s) per scenario`,
    "",
  ];

  for (const business of report.businesses) {
    lines.push(
      `${business.businessName}: ${business.passed}/${business.scenarios} scenarios passed, ${usd(business.costUsd)}, median ${seconds(business.medianDurationMs)}, p95 ${seconds(business.p95DurationMs)}`
    );

    for (const result of report.scenarios) {
      if (result.businessId === business.businessId && !result.passed) {
        lines.push(
          `  FAIL ${result.scenarioId} (${runsPassed(result)} runs): ${firstFailures(result)}`
        );
      }
    }
  }

  lines.push(
    "",
    `Total: ${report.total.passed}/${report.total.scenarios} scenarios passed, ${usd(report.total.costUsd)}, median ${seconds(report.total.medianDurationMs)}, p95 ${seconds(report.total.p95DurationMs)}`
  );

  const categories = Map.groupBy(
    report.scenarios.flatMap(({ runs }) =>
      runs.flatMap(({ category }) => (category === null ? [] : [category]))
    ),
    (category) => category
  );

  if (categories.size > 0) {
    lines.push(
      `Escalations by category: ${[...categories]
        .map(([category, runs]) => `${category} ${runs.length}`)
        .join(", ")}`
    );
  }

  const check = report.knowledgeCheck;

  if (check !== undefined) {
    lines.push(
      `Knowledge check on ${check.businessName}: ${check.passed ? "passed" : `FAIL ${check.failures.map(oneLine).join("; ")}`}, ${usd(check.costUsd ?? 0)}, ${seconds(check.durationMs)}`
    );
  }

  return lines.join("\n");
};

const changeLabel = ({ before, after }: ScenarioChange) => {
  if (before === undefined) {
    return "new";
  }

  if (before.passed && !after.passed) {
    return "REGRESSED";
  }

  return after.passed && !before.passed ? "fixed" : "changed";
};

export const formatChanges = (
  previous: EvaluationReport,
  changes: ScenarioChange[]
) => {
  const header = `Compared with the run of ${previous.startedAt} (${previous.model}): ${previous.total.passed}/${previous.total.scenarios} passed then`;

  if (changes.length === 0) {
    return `${header}. No scenario changed.`;
  }

  return [
    `${header}. Changed scenarios:`,
    ...changes.map(
      (change) =>
        `  ${changeLabel(change)} ${change.businessName} ${change.scenarioId}: ${change.before === undefined ? "-" : runsPassed(change.before)} -> ${runsPassed(change.after)} runs`
    ),
  ].join("\n");
};
