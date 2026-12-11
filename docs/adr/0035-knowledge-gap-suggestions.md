# ADR-035: Knowledge-gap suggestions from escalated Tickets

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

- `docs/product.md` (Section 4) lists knowledge-gap suggestions: questions that keep getting escalated because the knowledge doesn't answer them (#156).
- ADR-032 records an Escalation category on each Ticket. `missing_knowledge` marks the Tickets a Q&A entry could have prevented.
- Production and evaluations share one OpenRouter key with a small monthly limit (ADR-033).

## Decision

- **A Business admin asks for suggestions.** The console calls `knowledgeGaps.find`, which runs one model call inside the request, with a 60-second timeout. No worker or schedule.
- **The input is the Business's `missing_knowledge` Tickets from the last 30 days**, at most the 200 newest. Each Ticket is labelled T1, T2… and sent with its Handoff summary's `customerWants` and `escalationReason`, each cut to 500 characters. Customer Messages are not sent.
- **The model returns groups** of Tickets where Customers asked the same question, each with a question in the Customers' language and one sentence on what they wanted. The server drops unknown refs, keeps each Ticket in its first group only, and drops groups with fewer than 2 Tickets. It keeps at most 20.
- **A grouping replaces the open suggestions.** It keeps the ones that were dismissed or turned into a Q&A entry. A group is left out when every one of its Tickets already belongs to a dismissed or answered suggestion. A new Ticket in it brings the group back.
- **The model is called only when a Ticket came in since the last successful grouping** that no dismissed or answered suggestion holds. Otherwise `find` answers `nothing_new` and costs nothing.
- **Each grouping is a `knowledge_gap_runs` row** with its status, Ticket count, model, tokens, cost, and error. One run at a time per Business. A run left `running` longer than the timeout counts as failed.
- **The page shows how Operators answered**: their Messages in each Ticket's Conversation between its opening and its closing, the last 5 per suggestion. This is read from the database, so viewing costs nothing.
- **Turning a suggestion into a Q&A entry** uses the Q&A form with the question filled in. The admin writes the answer. `qaEntries.create` takes the suggestion's id and closes it in the same transaction.

## Reasons

- **On request, not on a schedule:** the admin decides when to spend a model call, and the shared key stays predictable.
- **The Handoff summary, not the transcript:** it is already a short statement of what the Customer wanted, written by the AI. It keeps the prompt to about 100 tokens per Ticket and keeps Customer Messages out of a second prompt. 200 Tickets come to about 20,000 input tokens, about $0.003 on Claude Haiku 5.5.
- **Comparing Tickets, not text:** the model's wording changes between runs, but a Ticket's id doesn't, so "seen before" is decided by Tickets.
- **The admin writes the answer:** the AI escalated because it didn't know. A drafted answer would be a guess presented as knowledge.

## Alternatives considered

- **Running after every new Ticket, or on a schedule:** fresher suggestions, but a model call each time, whether or not anyone looks.
- **A worker with a pending run, as in ADR-029:** survives a restart, but needs another worker lane and polling for an action an admin starts and waits for.
- **Grouping by embeddings and a similarity threshold:** no generation cost, but needs an embedding model and a threshold to tune, and still needs a model to write the question.
- **Sending the Customer's Messages:** could group more precisely, at several times the tokens and with raw Customer text in the prompt.

## Not decided here

Showing suggestions anywhere but the Knowledge page, and a metric of how many escalations a Q&A entry prevented.
