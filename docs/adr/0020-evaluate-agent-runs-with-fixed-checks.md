# ADR-020: Evaluate the Agent run with fixed checks

- **Status:** Accepted. Runs can be limited to named scenarios and to a cost, by ADR-033.
- **Date:** 2026-12-09

## Context

- Each Simulated Business has Test scenarios: a Customer's Messages and the decision the AI should make (`docs/product.md`, Section 8; `@tuntas/simulation`).
- Changes to the prompt, the model (ADR-007), tools, or knowledge need a before and after. Tests use a fake model (`docs/agents/testing.md`), so they can't show how the AI behaves.
- The same model can give different answers to the same prompt.
- The default model costs $0.02 input and $0.20 output per million tokens, so a run of every scenario costs cents.

## Decision

- **`vp run evaluate` runs every Test scenario through the real model**, on demand and never in CI.
- **It runs the Agent run's decision step, not the whole flow.** It calls `decideAsBusiness`, which reads the Business and its Knowledge document from the database the way an Agent run does, then uses the same `buildPrompt` and `decide`. The scenario's Messages stay in memory. Nothing is written to Conversations, Tickets, or the outbox.
- **Fixed checks decide whether a run passes:**
  - the decision is the expected one, reply or escalate;
  - a reply states each fact in `mustState`;
  - the Customer-facing message states no fact in `mustNotState`.

  A fact is stated when any of its regular expressions matches, ignoring case.

- **Each scenario runs 3 times by default** (`--repeat`). A scenario passes only when every run passes, and the report shows how many did.
- **The report** lists pass or fail per scenario and per Business, with cost and median and p95 latency. It is saved as JSON in `apps/server/evaluation-reports/` (gitignored), with the AI's messages. `--compare <file|latest>` lists the scenarios whose result changed since a saved report.

## Reasons

- **Fixed checks are cheap, deterministic, and easy to explain.** A failure names the fact that is missing or the decision that differs.
- **The decision step is where the AI's behavior lives.** The flow around it (locks, retries, Tickets) is covered by tests with a fake model, and running it here would add database writes without telling more about the AI.
- **Reading the Knowledge document from the database** means the evaluation sees what an Agent run sees, including a Business admin's edits. Tools will be read the same way once they exist.
- **Requiring every run to pass** shows a flaky scenario as a failure instead of hiding it behind a lucky run.

## Consequences

- **Regular expressions are rigid.** "Rp300.000" and "300 ribu" need separate patterns, and a reply that negates a fact ("not Rp10.000") still matches it. Scenario authors write patterns for the usual phrasings.
- **The checks don't judge tone, language, or helpfulness**, only the decision and the listed facts.
- **A run costs money and needs `OPENROUTER_API_KEY`** and a seeded database (`vp run db:seed`).
- **Reports hold AI output.** They stay local and contain only fictional Businesses.

## Alternatives considered

- **An LLM judge** that grades each reply against the expected outcome: handles paraphrases and tone, but costs another model call, adds its own variance, and is harder to trust. It comes in if fixed checks prove too rigid, for example when many failures turn out to be correct paraphrases.
- **Running the whole Agent run** through the worker with real database writes: closer to production, but slower, and it tests what the fake-model tests already cover.
- **One run per scenario:** cheaper, but one lucky or unlucky answer decides the result.
- **An evaluation framework** (Promptfoo, Evalite, Braintrust): reports and dashboards for free, but another tool to learn and configure for about 30 scenarios with simple checks.

## Not decided here

An LLM judge, a target pass rate, and tracking results over time beyond comparing two reports.
