# ADR-033: Limit what an evaluation spends

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

- `vp run evaluate` (ADR-020) runs every Test scenario 3 times through the real model. With Claude Haiku 5.5 (ADR-023), a run costs about $0.0007 and a full evaluation of 38 scenarios about $0.08.
- The evaluation uses the same OpenRouter key as the Agent runs, and the key has a small monthly limit. On 2026-12-09 evaluations and probes used the whole limit, so Agent runs would have failed too.
- Most of that spend came from running every scenario again to check a change that touched a few of them.

## Decision

- **`--scenario <id>`, repeatable, runs only the named Test scenarios.** It works with `--business`. An unknown id stops the evaluation before any run. The knowledge check runs only when no scenario is named.
- **`--max-cost <usd>` stops starting new runs once the finished runs cost that much.** It defaults to $0.15, which is above a full evaluation at the default `--repeat`. Runs already started finish. A run that was not started fails with "Not run: the evaluation reached its $X cost limit", so its scenario fails in the report.
- **The evaluation prints how many runs it will start** and the limit, before the first run.

## Reasons

- **Checking only the scenarios a change touches** is the largest saving: one scenario at 3 runs costs about $0.002 instead of $0.08.
- **A limit in dollars** guards against a high `--repeat` or a model that costs more than expected. The cost comes from OpenRouter after each run, so the limit can't stop a run that is already going; with `--concurrency 4`, it can go over by up to 3 runs.
- **Failing the runs that didn't start** keeps the rule that a scenario passes only when every run passes (ADR-020).

## Alternatives considered

- **A separate OpenRouter key for evaluations** with its own limit: protects the Agent runs, but it's another key to manage for a side project. The key stays shared, and the scenario filter and the cost limit keep evaluations inside it.
- **Asking for confirmation with a cost estimate** before running: one more step on every run, and the limit already stops a run that grows too large.
- **Fewer runs per scenario by default:** cheaper, but hides flaky scenarios (ADR-020).

## Not decided here

Prompt caching for Agent runs, which would lower the cost of every run, in production and in evaluations (#169, ADR-034).
