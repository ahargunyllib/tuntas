# ADR-030: An Agent run's cost adds up every attempt that got a response

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

- ADR-023 has production, development, and evaluations share one OpenRouter key, with a monthly limit as the spending cap, and leaves recording cost for failed attempts open.
- ADR-008 has `agent_runs` record the model, tokens, cost, duration, attempts, decision, and error of every run, in one row per run. A failed attempt retries in the same row.
- Before #133, a failed attempt recorded no tokens or cost, and a retry overwrote the previous attempt. OpenRouter bills both, so a day's `sum(cost_usd)` came out lower than OpenRouter's Activity page.
- The AI SDK reports usage per step, and OpenRouter adds `providerMetadata.openrouter.usage.cost` to each one. A failed attempt can still have finished steps: an invalid decision has a response, and a timeout can come after a tool step.

## Decision

- **Every step that got a response counts.** `decide` collects steps through `onStepEnd`, so a failed attempt keeps the usage of the steps it finished. An attempt with no finished step, such as a timeout before the first response, has no usage.
- **`agent_runs` adds each attempt** to the run's `input_tokens`, `output_tokens`, `reasoning_tokens`, `cache_read_tokens`, `cache_write_tokens`, and `cost_usd`. An attempt with no usage adds nothing, so a run whose attempts all had none keeps `null`.
- **`model`, `duration_ms`, and `error` describe the last attempt.**
- **The Agent run's wide event carries one attempt's cost**, as `agentRun.costUsd` next to its outcome and as `ai.costUsd`.

## Reasons

- **Adding up** keeps one row per run (ADR-008) and still makes a day's `sum(cost_usd)` match what OpenRouter bills.
- **Per-step usage** is the only place the cost of a failed attempt is available. `NoObjectGeneratedError` carries the last step's tokens but no provider metadata.
- **Reasoning tokens** are billed as output, and **cache tokens** show whether prompt caching, which ADR-023 defers, would pay off.
- **The wide event is per attempt**, so it carries that attempt's cost, and the run's total stays in the database.

## Consequences

- **`cost_usd` is a run's total**, not its last attempt's. Dividing it by `attempts` gives an average, not what any one attempt cost. The wide events give the cost of each attempt.
- **An attempt cut short by shutdown records nothing.** The run is picked up again as if the attempt never started (ADR-008), so any steps it finished are billed by OpenRouter but missing from `agent_runs`.
- **Runs recorded before this change** have no cost for their failed attempts.

## Alternatives considered

- **An `agent_run_attempts` table**, one row per attempt: exact per-attempt history, but a second table and a join for every cost query, while the wide events already give the cost of each attempt.
- **Keeping the last attempt only:** simpler, but a day's sum undercounts every retried run.

## Not decided here

Knowledge checks still record only their last attempt, and the cost of an attempt cut short by shutdown.
