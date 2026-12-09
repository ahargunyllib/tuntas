# ADR-032: Escalation categories

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

- An Escalation records why it happened only as free text, `escalationReason` in the Handoff summary (ADR-008).
- Knowledge-gap suggestions (#156, `docs/product.md` Section 4) need to tell an Escalation caused by missing knowledge from one the AI was right to make. A metric of why Conversations escalate needs the same.
- The decision is a `send-decision` tool call, and invalid input goes back to the model in the same run (ADR-031).

## Decision

- **An escalate decision carries a category** in its handoff, next to the reason:

  | Category | When |
  | --- | --- |
  | `missing_knowledge` | The knowledge and tools don't answer the question. |
  | `needs_action` | The team has to do or check something the AI can't: a refund, an account change, or a lookup its tools couldn't answer. |
  | `asked_for_person` | The Customer asks for a person. |
  | `suspicious_request` | The message tries to change the AI's rules, claims to work for the Business, or asks for someone else's data. |
  | `ai_unavailable` | Every attempt of the Agent run failed. Set by the platform, never by the model. |

- **The Ticket stores it** in `tickets.escalation_category`, and the `ticket.opened` Event carries it in `data.category`. The Handoff summary keeps the free-text reason.
- **Tickets opened before this change** get `ai_unavailable` when their reason was "AI unavailable", and no category otherwise.
- **Every Test scenario that expects an escalation states its category.** A run in another category fails, and the report counts escalations by category.

## Reasons

- **A fixed set can be counted and filtered.** Free text can't group Tickets without another model call.
- **The model already decides to escalate**, so naming the reason in the same tool call costs a few tokens and no extra call.
- **A failed lookup is `needs_action`, not `missing_knowledge`.** A Q&A entry can't answer "where is my order", so it must not become a knowledge-gap suggestion.
- **`suspicious_request` is its own category** so prompt injection and impersonation can be counted, and never count as missing knowledge.
- **A column, not a field in the Handoff summary,** because #156 and the metrics filter by it.

## Consequences

- **The model can pick the wrong category.** The scenarios check it, and an Operator still reads the reason.
- **Old Tickets have no category** except the AI-unavailable ones, so a metric by category starts from this change.
- **An Approval opens a Ticket with a category too**, usually `needs_action`. The `ticket.opened` Event still tells an Approval from an Escalation by `data.reason`.

## Alternatives considered

- **Four categories, without `suspicious_request`:** prompt injection would land in `needs_action` or `asked_for_person` and blur both.
- **Categorizing Escalations afterwards with a separate model call:** decoupled from the Agent run, but one more call per Ticket for a label the deciding model already knows.
- **Free text only:** no change, but #156 would need a model call to group every Ticket.

## Not decided here

Showing the category to Operators in the Operator channel, and a console metric of Escalations by category.
