# ADR-018: No agent runs in a conversation that has a ticket

- **Status:** Accepted. ADR-025 keeps this rule for Approvals.
- **Date:** 2026-12-09

## Context

- ADR-008 runs the AI for a conversation that is open, has no ticket that is Open or In progress, and has a customer message newer than its last finished run.
- A ticket also moves through Waiting on customer, Resolved, and Closed (docs/product.md, Section 6). A customer reply moves Waiting on customer and Resolved back to In progress, for the owner. A Closed ticket is locked.
- Under ADR-008's rule, once a ticket leaves In progress, the AI answers every customer message sent while an operator handled the ticket. It also answers the replies meant for the owner.
- A message the customer sends while the escalating run is still thinking isn't answered by that run either.
- A conversation closes after the business's idle time, 24 hours by default. A ticket can stay Waiting on customer or Resolved for N days, 3 by default.

## Decision

- **A conversation that has a ticket gets no more agent runs**, whatever the ticket's state. This replaces ADR-008's "no ticket that is Open or In progress".
- **The rest of ADR-008's rule stands:** the conversation is open, it has a customer message newer than its last finished run, and it has been quiet for the pause.
- **The conversation belongs to the ticket until the ticket is Closed.** It doesn't close from idle time before that, and it closes when the ticket does. The customer's next message starts a new conversation, which the AI answers.

## Reasons

- **The owner gets every reply.** Waiting on customer and Resolved both expect the customer's reply to reach the owner, so the AI answering it would skip the operator and could contradict them.
- **No answer twice.** Messages sent during the ticket were the operator's to handle, so the AI never answers them later.
- **One conversation, one outcome.** "A conversation that produced a ticket ends as escalated" stays true, so metrics don't mix AI answers and escalations in one conversation.
- **The simplest rule** that holds for every ticket state: whether a ticket exists, not its state or its timestamps.

## Consequences

- **Two behaviors outside agent runs now carry this decision**, and neither is built yet: idle-time closing skips a conversation whose ticket isn't Closed, and closing a ticket closes its conversation. If either is built wrong, the customer's messages after a Closed ticket land in a conversation that nobody answers, so their tests must cover it.
- **The AI in the new conversation doesn't see the old ticket.** Linking a new ticket to a Closed one needs that context, and is decided when it is built.
- **A customer's "thanks" after Resolved reopens the ticket**, as docs/product.md already says. Operators resolve it again.

## Alternatives considered

- **The AI answers again after Closed, in the same conversation, only for messages sent after the close:** it would see the old ticket's history, but one conversation could hold several tickets and outcomes. With the default settings the conversation has already been idle for N days by then, so it closes right away anyway.
- **The AI answers again after Resolved, and its escalation reopens the ticket:** it would keep a "thanks" from reopening a ticket. But the AI would judge whether a ticket is still resolved, which only operators decide, it could contradict the operator, and it changes the product rule that a reply reopens the ticket.

## Not decided here

How approvals interact with this rule. ADR-008 expects a new run after an operator's approval, and an approval is a ticket. The approvals design revisits this rule.
