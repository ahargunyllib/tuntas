# ADR-029: Knowledge checks find conflicting, outdated, and unclear knowledge

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

- `docs/product.md` (Section 7) has the console warn about knowledge that conflicts, looks outdated, or is unclear (#106).
- ADR-027 gives every Knowledge document and Q&A entry a label (D1, Q1) and keeps all of a Business's knowledge under the Knowledge limit, so one prompt can read all of it.
- ADR-008 runs Agent runs from database state with a worker, not from in-memory queues.

## Decision

- **A change schedules a Knowledge check.** Adding, editing, removing, importing, or saving onboarding answers keeps one pending `knowledge_checks` row per Business, due 60 seconds after the last change. A burst of edits makes one check.
- **A worker runs due checks** from database state, as ADR-008 does for Agent runs: one lane, a 10-second sweep, never two checks for the same Business at once. A check left running by a restart fails and a new one is scheduled.
- **One model call checks all the knowledge**, with its labels and today's date. It returns `{ kind, refs, passage, reason }` for each problem: `conflict`, `outdated`, or `unclear`. The server resolves refs to sources and drops unknown ones, and a warning left with no source. With no knowledge, no model is called.
- **A check replaces the Business's open warnings.** A dismissed warning stays dismissed while none of its sources changed since the dismissal: a new warning with the same kind and sources is skipped. Once a source changes, the dismissal ends and the warning can come back. Removing a source drops its warnings at once.
- **A failed check retries once after a minute,** then gives up until the next change. The last warnings stay.
- **The console** lists open warnings on the Knowledge page, marks each document and Q&A entry they name, shows a document's warnings on its page, and lets a Business admin dismiss one.
- **`vp run evaluate`** also checks Rumah Rapi's knowledge plus a document with a different return window, and expects a conflict naming both.

## Reasons

- **Debouncing** keeps the cost to one model call per burst of edits, not one per keystroke-save.
- **One call over all the knowledge** is what finds conflicts between documents. The Knowledge limit keeps it within one prompt.
- **Replacing warnings** keeps them in step with the knowledge without matching the model's free text from one run to the next.
- **Ending a dismissal when a source changes** means an admin isn't asked twice about text they accepted, but a new edit is checked again.

## Consequences

- **Each change costs a model call** about the size of the Business's knowledge, a minute later. The cost and tokens are stored on the check.
- **Warnings lag the knowledge by about a minute,** and the console shows that a check is running.
- **A model's judgement can be wrong.** A Business admin dismisses a false warning; a missed one isn't caught.
- **Without `OPENROUTER_API_KEY`, checks stay pending,** like Agent runs.

## Alternatives considered

- **Checking only the changed document against the rest:** cheaper, but still needs all the knowledge in the prompt, and misses problems inside unchanged text that has become outdated.
- **Checking on demand with a button:** simpler, but admins would forget, and the issue asks for warnings when knowledge changes.
- **Rules without a model** (dates in the past, repeated numbers): cheap, but can't tell a conflict from two different facts.

## Not decided here

A scheduled re-check for knowledge that becomes outdated with time alone, and showing a warning's passage highlighted in the document.
