# ADR-025: Approvals for needs-approval Tools

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

- A consequential write, such as a refund, is prepared by the AI and approved by an Operator (`docs/product.md`, Section 5). ADR-021 didn't offer needs-approval Tools at all.
- An Approval waits for a person for minutes or hours, outside any Agent run (ADR-008), so the AI SDK's in-call tool approval doesn't fit.
- One Owner per Ticket: only the Owner replies to the Customer. After a Ticket opens, the AI steps back (ADR-018).
- Discord can deliver a button press twice, and an Owner can press twice.

## Decision

- **A needs-approval Tool is offered like any other Tool**, under the same identity rule (ADR-024). Calling it doesn't reach the Business. It records a proposed call and tells the model the action waits for approval and that it must escalate.
- **One proposed call per Agent run.** A second proposal gets "another action already waits for approval".
- **A run that proposes a call must escalate.** If it replies instead, the decision is invalid and the run tries again, as for any invalid decision. A reply could tell the Customer the refund is done.
- **The escalation opens an Approval:** a Ticket with an `approvals` row holding the Tool, the input, and the Customer reference at proposal time. The Handoff summary carries the reason. The Ticket card shows the proposed action and "Needs approval". The run records an `approval.requested` Event.
- **Only the Owner decides,** on an In progress Ticket, with Approve or Reject on the card (`operatorChannel.decideApproval`). Another Operator gets `TICKET_OWNED_BY_ANOTHER_OPERATOR`; an Open Ticket must be claimed first.
- **Approving makes the call once.** The decision locks the Ticket and its Approval, calls the Tool inside that transaction, and stores the outcome on the Approval. The call sends `Idempotency-Key: <approval id>`. A second press waits for the lock and gets `APPROVAL_ALREADY_DECIDED`.
- **Rejecting never calls the Tool.**
- **Each decision is an Event** (`approval.approved` or `approval.rejected`) with the Operator who decided. A system post in the Ticket thread gives the result.
- **The AI stays out.** ADR-018 holds for Approvals: the Owner tells the Customer the result.
- **An approved call that fails stays approved,** with its failure recorded and posted. The Owner handles it; there is no retry.

## Reasons

- **The Tool's input schema validates the proposal** the same way as a real call, and the model uses one mechanism for every Tool.
- **Holding the lock during the call** makes a double press harmless without an extra "executing" state or a recovery worker. If the server dies mid-call, the transaction rolls back, the Approval stays pending, and approving again sends the same idempotency key.
- **The Owner already talks to the Customer,** so the Owner, not the AI, reports the outcome.

## Consequences

- **A database transaction stays open for up to the Tool timeout** (10 seconds) while an approved call runs. Approvals are rare, so the pool can afford it.
- **A Business's needs-approval endpoint should honor `Idempotency-Key`,** as a safe-write endpoint already must.
- **The Tool as it is at approval time is called,** not as it was at proposal time. A deleted Tool makes the call fail.
- **A run that keeps proposing and replying** ends as "AI unavailable" after its attempts, without an Approval.
- **`offeredTo` no longer has "no one":** every Tool is offered to every Customer or to Verified Customers only.

## Alternatives considered

- **A `proposedAction` field in the decision schema:** the input would need its own validation against the Tool's schema, and the decision schema would grow for every run.
- **An "executing" state and a recovery worker:** no transaction held during the call, but more states and a worker to finish or undo stuck calls.
- **A new Agent run after the decision to tell the Customer:** contradicts ADR-018 and could contradict the Owner.
- **Any Operator may approve:** two people could give the Customer different answers.

## Not decided here

Approval reminders or expiry, more than one proposed call per Ticket, and retrying a failed approved call.
