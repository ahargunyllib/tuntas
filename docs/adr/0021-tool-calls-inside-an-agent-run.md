# ADR-021: Tool calls inside an Agent run

- **Status:** Accepted. Needs-approval Tools are offered as proposals by ADR-025. Tools from an MCP server are added by ADR-026. The decision is a tool call, and the last step offers only it, by ADR-031.
- **Date:** 2026-12-09

## Context

- A Business registers HTTP Tools so the AI can read live data, such as an order's status, and make low-risk writes, such as resending an invoice (`docs/product.md`, Sections 5 and 7).
- Each Tool has a Risk level: read, safe write, or needs approval. Some Tools also need a verified Customer identity, which Tuntas can't establish yet.
- An Agent run that didn't finish starts again from the beginning (ADR-008). That was safe because a run changed nothing before its final transaction. A Tool call changes that: it reaches another system in the middle of a run.
- Customer text is untrusted (ADR-008), so the prompt can't be what stops a Tool from being called.

## Decision

- **The AI calls Tools in the decision step.** `generateText` gets the Business's Tools and runs up to 5 tool steps. After the fifth, it must answer without tools (`toolChoice: "none"`). Every run still ends in the reply-or-escalate decision.
- **Code decides which Tools the AI sees.** A run offers only read and safe-write Tools that need no verified identity. A needs-approval Tool, or one that needs a verified identity, isn't offered, so the model can't call it, whatever the Customer writes.
- **A Tool call is a `POST` of the input as JSON** to the Tool's endpoint, with its secret headers, a 10-second timeout, and the response cut to 8,000 characters. Input is checked against the Tool's input schema before the request.
- **A safe-write call sends an `Idempotency-Key`** derived from the Agent run, the Tool, and the input. A restarted attempt of the same run sends the same key, so the Business's system can ignore the repeat. A Tool that registers as safe write accepts that duty.
- **A failed call is a result, not an error.** A timeout, a refused address, or an HTTP error goes back to the model as the Tool's result, and the run decides what to do with it, usually to escalate.
- **Tool calls are recorded** in `tool_calls` with the run, the attempt, the input, the outcome, the HTTP status, the cut result, and the duration. They are written with the run's final transaction, or with its failure.
- **An Escalation's Handoff summary lists the Tool calls** of the run: the Tool, the input, the outcome, and the result cut to 500 characters. Tuntas adds them from what happened, not from what the model says happened.

## Reasons

- **Offering a Tool is the only gate that holds against prompt injection.** A model can't call a Tool that isn't in the request.
- **Idempotency keys keep "start again" safe** for low-risk writes without a durable execution engine. A read is safe to repeat as it is.
- **Failures as results** let the model explain the problem or escalate, instead of failing the whole run and showing the delay notice.
- **Operators need to see what the AI checked** before they answer. The recorded Tool calls are the truth; a model's summary of them could be wrong.

## Consequences

- **A restarted run calls its Tools again.** Reads cost time; safe writes depend on the Business honoring the idempotency key.
- **A run takes longer.** Each tool step is another model call and an HTTP request. The run's timeout covers all of them.
- **The Tool's result enters the prompt.** It is data from the Business's own system, cut to a fixed size, but it is still untrusted text to the model.
- **Needs-approval Tools do nothing yet.** Proposing them and waiting for an Approval come later.
- **Identity-requiring Tools do nothing yet.** They wait for Customer identity verification.

## Alternatives considered

- **The AI SDK's tool approval (`needsApproval`)** for needs-approval Tools: it pauses inside one call, while an Approval waits for an Operator for minutes or hours, outside any run (ADR-008).
- **A durable execution engine** (DBOS, or the Workflow SDK): resumes after the last finished call, so no call repeats. It is a new dependency for a problem idempotency keys cover while writes stay low-risk.
- **Telling the AI in the prompt which Tools it may not call:** the Customer's text can argue with the prompt, but not with code.
- **MCP servers as Tools:** `docs/product.md` allows them. Plain HTTP comes first because every Simulated Business can expose it with the same contract.

## Not decided here

Approvals for needs-approval Tools, Customer identity verification, MCP Tools, and per-Business limits on steps and timeouts.
