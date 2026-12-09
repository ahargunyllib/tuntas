# ADR-031: The Agent run's decision is a tool call

- **Status:** Accepted. Amends ADR-008 and ADR-021.
- **Date:** 2026-12-10

## Context

- ADR-008 makes every Agent run end in a reply-or-escalate decision, produced with `Output.object`. ADR-021 adds tool steps before it.
- `Output.object` sends `response_format: json_schema` on every step, the tool steps too. Any text the model writes in a tool step is already a valid final decision.
- Claude often writes a short text before it calls a tool ("let me check that"). Under the schema, that text becomes `{"action":"reply","message":"Baik, saya cek dulu…"}`, the step ends, and the tool is never called (#160). It happened in about 2% of tool scenario runs: 4/144 during #126, and 2/140 in a probe that logged every step. In both probe failures the first step ended with `{"action":"reply","message":""}` and no tool call.
- A "will check" message passes validation and is sent. The Customer gets a promise and nothing after it. An empty message fails as an invalid decision and is retried behind the delay notice.

## Decision

- **The decision is a call to a `send-decision` tool**, with the decision schema as its input. `generateText` gets no `Output.object`, so the model's text in any step is never a decision and never reaches the Customer.
- **A run ends when a step calls `send-decision` on its own, with valid input.**
  - A `send-decision` call next to other tool calls isn't taken. Its result tells the model to wait for the other results and call it again on its own.
  - Invalid input, such as an empty message or an escalation without a Handoff summary, goes back to the model as a tool error in the same run, so it can correct it.
- **The last step offers only `send-decision`** (`activeTools`), in place of `toolChoice: "none"`. Anthropic doesn't allow a forced tool choice with extended thinking (ADR-023).
- **A run that ends without a valid `send-decision` call fails as an invalid decision** and retries, as ADR-008 describes.
- **The tool's name has a hyphen**, which a Business's HTTP Tool name can't have, so they can't collide. An MCP Tool with the same name is hidden by it.

## Reasons

- **It removes the cause instead of asking the model to avoid it.** A prompt rule would make "will check" rarer, but the run would still send it when it happens.
- **A failure becomes visible.** A run that doesn't send a decision is retried, and its error says so, instead of a Customer getting a promise.
- **Corrections stay inside the run.** An invalid decision used to fail the whole attempt and trigger the delay notice. Now the model sees the error and can send a valid one in the next step.

## Consequences

- **The JSON isn't constrained while it is written.** Zod still checks it, and an invalid decision goes back to the model, which costs another step.
- **A model that keeps sending invalid decisions uses up to 6 steps** before the attempt fails, instead of one.
- **ADR-008's argument against "an `escalate` tool"** was that a model can answer without calling it. That still holds: a model can stop without calling `send-decision`. The difference is that such an answer is never sent, and the run retries.
- **Tests script the fake model's `send-decision` calls** instead of its text.

## Alternatives considered

- **A prompt rule only** ("the message is final; call tools first"): cheap and reversible, but the cause stays and a failure stays silent.
- **Tool steps without a schema, then one more call with `Output.object` and no tools:** keeps constrained JSON, but adds a model call to every run that used a tool.
- **A guard that rejects a reply without a tool call:** most replies come from the knowledge and need no tool, so code can't tell a missing call from a correct answer.

## Not decided here

Whether a strict tool schema (constrained input for tools) is worth requiring of providers.
