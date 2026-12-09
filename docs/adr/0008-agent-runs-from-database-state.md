# ADR-008: Agent runs driven by database state

- **Status:** Accepted. The rule for which conversations need a run is superseded by ADR-018. Tool calls inside a run are added by ADR-021. The decision is a tool call instead of `Output.object` by ADR-031.
- **Date:** 2026-12-08

## Context

- The AI runs inside the server (ADR-003) and calls models through the AI SDK and OpenRouter (ADR-007).
- `receiveMessage` returns at once, and the answer goes out later through the outbox (ADR-006).
- The server can stop in the middle of an answer, and a model call can take seconds or fail.
- Customers on Telegram often send several short messages in a row.
- The first slice has one knowledge document per business and no business tools.
- After an escalation, the AI stays silent while the ticket is Open or In progress, and operators see a handoff summary and the sources the AI used (docs/product.md).

## Decision

- **An agent run is one AI turn for one conversation**, recorded in `agent_runs`.
- **Database state decides which conversations need a run**, not an in-memory queue:
  - A conversation needs a run when it is open, has no ticket that is Open or In progress, and has a customer message newer than its last finished run.
  - `receiveMessage` wakes the worker. A sweep at startup and every few seconds catches the rest.
  - The worker locks the conversation with `FOR UPDATE SKIP LOCKED`, so a conversation has one run at a time.
  - A run starts once the conversation has had no new customer message for 3 seconds, and answers all of them at once.
- **A run that didn't finish starts again from the beginning.** The reply, its outbox command, and the end of the run are written in one transaction, so a restart never sends a reply twice.
- **The prompt** holds the instructions, the whole knowledge document, and this conversation's messages. There is no retrieval.
- **Every run ends in a decision**, produced with `generateText` and `Output.object`, and validated with Zod:

  ```ts
  { action: "reply" | "escalate", message, sources: string[], handoff?: { ...HandoffSummary, urgency } }
  ```

  - `reply` saves the message and sends it.
  - `escalate` opens a ticket with the handoff summary and sends the customer one handover message.
  - `sources` are the headings of the knowledge sections the AI used.

- **Limits:** a step limit for the tool loop, and a timeout per run.
- **When a run fails** (an error after the SDK's retries, no valid decision, or a timeout):
  - On the first failure, the customer gets one message saying the answer will take a moment.
  - The run is retried with a backoff, up to 3 attempts.
  - After that, the conversation escalates. The reason is that the AI is unavailable, and the handoff summary lists the customer's latest messages instead of an AI summary.
- **`agent_runs` records** the model, tokens, cost, duration, attempts, decision, and error of every run.
- **Customer text is untrusted.** Rules about what a tool may do are enforced in code, not in the prompt.

## Reasons

- **The state survives restarts** without another service. One replica (ADR-003) and `SKIP LOCKED` (ADR-005) make it safe.
- **Starting again is safe** because a run changes nothing until its final transaction. That holds while the AI has no tools with side effects.
- **Waiting for a pause** gives one answer to a burst of messages, which reads better and costs less.
- **A required decision** means every run ends with a valid next step. It doesn't depend on whether a model chooses to call an `escalate` tool, and it works on any model that supports structured output (ADR-007).
- **Retrying before escalating** keeps a short provider outage from filling the queue, and the customer still hears back.
- **Run records** give cost, metrics, and the test scenarios something to measure (docs/product.md, Section 8).

## Consequences

- **A reply takes at least the 3-second pause** plus the model's time.
- **A restarted run pays for its model calls again.**
- **Tools with side effects end the "start again" assumption.** Those tools will need idempotency keys or a durable execution engine, decided when they arrive.
- **Waiting for an operator's approval happens outside a run.** The pending approval is ticket state, and a new run starts after the decision.
- **Prompt cost grows with the knowledge document**, and prompt caching depends on the model (ADR-007).
- **`agent_runs` is a new table** in the first slice.

## Alternatives considered

- **An in-memory queue:** simplest, but a restart loses pending answers.
- **A durable execution engine now** (DBOS, or the Workflow SDK with `@ai-sdk/workflow`): resumes from the last step and supports long waits. Nothing in the first slice needs either, and writing the pattern by hand first shows what an engine takes over.
- **A job queue library** (pg-boss, or BullMQ with Redis): another layer over state the database already holds, and Redis would be one more service.
- **An `escalate` tool instead of a decision:** a model can answer without calling it.
- **A separate classifier for escalation and urgency**, such as Jev through OpenRouter's Decisions API: typed answers with probabilities, at a fraction of a cent. But it is one more call, the API is in alpha, the AI SDK function is experimental, and the classifier doesn't see the knowledge document. It is worth comparing against the test scenarios once they exist.
- **Retrieval (RAG):** not needed for one document.
- **Escalating at the first failure:** a short provider outage would fill the queue.

## Not decided here

The prompt text, business tools and approvals, the test scenarios and evaluation, tracing, and per-business settings for the pause and the retries.
