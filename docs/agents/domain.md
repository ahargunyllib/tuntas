# Domain docs

How agents read and write this repo's domain documentation. Tuntas has one bounded context: customer support for a business.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, when it exists: the domain vocabulary.
- **`docs/product.md`**: what the product does, its scope, how conversations become tickets, and ticket states. Product only, no technical detail.
- **`docs/adr/`**: read the ADRs that touch the area you work in.

`GLOSSARY.md` does not exist yet. Don't flag its absence or create it upfront. The `/domain-modeling` skill creates it when the first term is resolved.

## Use the glossary's vocabulary

When your output names a domain concept (an issue title, a proposal, a test name), use the term as `GLOSSARY.md` or `docs/product.md` defines it. For example, a conversation and a ticket are different things. Don't drift to synonyms.

If the concept you need isn't defined yet, either you are inventing language the project doesn't use (reconsider), or there is a real gap (raise it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an ADR, say so explicitly instead of overriding it:

> _Contradicts ADR-006 (channel adapter interface), but worth reopening because…_

## ADR format

Tuntas ADRs don't use the `/domain-modeling` one-paragraph format. Copy the shape of the existing ones (see ADR-001):

- File `docs/adr/NNNN-slug.md`, title `# ADR-NNN: Title`, numbered after the highest existing ADR.
- `Status` and `Date` lines, then `Context`, `Decision`, `Reasons`, `Consequences`, and `Alternatives considered`. Add `Not decided here` when the scope needs a boundary.
- When a decision changes, write a new ADR and set the old one's status to `Superseded by ADR-NNN`. Don't delete it.
