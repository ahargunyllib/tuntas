# ADR-010: No code comments

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Agents write most of the code, and they add comments freely: restating the code, narrating changes, or excusing a shortcut.
- Comments are not checked. They go stale while the code moves on, and a stale comment misleads the next reader, human or agent.
- The reasons that do matter already have homes: ADRs for decisions, `docs/product.md` for product behavior, and GitHub Issues for unfinished work. Domain terms had no home and lived in schema comments.

## Decision

- **Code carries no comments.** The `tuntas/no-comments` lint rule (`scripts/lint/no-comments.ts`) reports every comment except tool directives: `oxlint-disable…`, `eslint-disable…`, `@ts-expect-error`, `@vitest-environment`, and triple-slash references.
- **Each explanation goes to its home**, sorted by `docs/agents/comments.md`: a better name, an ADR, `GLOSSARY.md`, or an issue.
- **`GLOSSARY.md` starts now**, with the domain terms the schema comments defined.

## Reasons

- **One source of truth.** A decision written once in an ADR can't drift from a copy in a comment.
- **Names over notes.** Banning comments pushes the explanation into names, which the type checker and every reader see.
- **Checked, not reviewed.** A lint rule holds the line for agents without review effort.

## Consequences

- A non-obvious line needs a name that explains it, or a pointer from an ADR to the symbol it governs.
- JSDoc is gone, so editor hovers show types only. Domain meaning is in `GLOSSARY.md`.
- Lint directives keep their `-- reason` text, which is part of the directive.

## Alternatives considered

- **Allow JSDoc on exported symbols only:** keeps hovers, but agents fill it with restated names, and it drifts like any other comment.
- **A per-file ratchet** (as in nesra-finance): needed only when a codebase has many comments. Tuntas had 66, removed in the same change.
