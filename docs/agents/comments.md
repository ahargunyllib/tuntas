# Code comments

Code carries no comments ([ADR-010](../adr/0010-no-code-comments.md)). The `tuntas/no-comments` lint rule reports every comment except tool directives (`oxlint-disable…`, `eslint-disable…`, `@ts-expect-error`, `@vitest-environment`, triple-slash references).

## Where the explanation goes instead

Sort what you were about to write, or a comment you find, into one of these kinds:

| Kind | What it is | Where it goes |
| --- | --- | --- |
| **Tautology** | Restates the name, signature, types, or an obvious step. | Nowhere. If the code is unclear, improve the name: `waitForServer`, not `ping` with a comment. |
| **Stale** | Describes code that no longer holds, or is a changelog ("previously…", "since #12"). | Nowhere. Git history keeps the record. |
| **Excuse** | Lets a shortcut stand: TODO, "for now", "workaround", a known limitation. | A GitHub issue that describes the problem and the fix ([issue tracker](issue-tracker.md)). |
| **Domain term** | What a business concept means: a conversation, a ticket, an agent run. | `GLOSSARY.md`, through `/domain-modeling`. |
| **Decision** | A non-obvious rule someone would break without it: an invariant, a provider constraint, a deliberate deviation. | The owning ADR in `docs/adr/`, naming the symbol it governs. If the ADR already says it, the comment is a tautology. |

When a comment mixes kinds, keep the most valuable part: decision over domain term over excuse.

## Lint directives

A directive that disables a rule carries its reason after `--`, which the rule allows:

```ts
// oxlint-disable no-barrel-file -- the package entry: the server imports everything from here.
```
