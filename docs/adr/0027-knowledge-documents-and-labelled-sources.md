# ADR-027: Knowledge documents and labelled sources

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

- A Business had one Knowledge document. `docs/product.md` (Section 7) builds knowledge from several places: onboarding, website URLs, uploads, and custom Q&A (#104, #105).
- Every Agent run puts all the knowledge in its prompt. Retrieval waits until the scenario report shows it pays off (#107).
- An Agent run's sources were free text from the model: section headings and tool names. Nothing checked them, and they couldn't link to a document.
- Operators need to see which knowledge the AI used (`docs/product.md`, Section 8), and knowledge warnings (#106) will point at documents too.

## Decision

- **A Business has many Knowledge documents.** Each has a title, Markdown text, and an origin. This ADR adds `manual`; imports add their own origins. Every document can be edited and removed.
- **The prompt labels each document** `D1`, `D2`, … in creation order, inside `<document ref="D1" title="…">`.
- **The model cites labels, the server resolves them.** A source from the model is `{ ref, section }`. The server maps the label to the document's ID and title and drops a label it doesn't know. It keeps the section only when it matches a heading of that document, ignoring case and leading `#`. Duplicates are dropped.
- **`agent_runs.sources` stores the resolved sources** as JSON: `{ kind: "knowledge_document", knowledgeDocumentId, title, section }`. The title is a snapshot, so a removed document still shows in old runs.
- **Tools are not sources.** Tool calls are recorded on their own (ADR-021).
- **Knowledge limit: 100,000 characters per Business**, counted over document text. A write past it fails with `KNOWLEDGE_LIMIT_REACHED`, checked under a lock on the Business row. The console shows the usage.
- **The migration keeps old sources** as sections of the Business's first document, minus names of its tools.

## Reasons

- **Labels are short and checkable.** The model copies `D2` more reliably than a title, and the server can refuse what it didn't offer. A test can then show that a run named a given document.
- **Resolved sources in the run** keep the console and future warnings from parsing model text.
- **A limit keeps the full-knowledge prompt bounded** until retrieval exists. 100,000 characters is about 25,000 tokens, far above each Simulated Business's 2,400 characters.

## Consequences

- **Labels change when a document is added or removed.** They are only meaningful inside one prompt; stored sources use IDs.
- **A section the model names but the document lacks** is stored as `null`, so the source still names the document.
- **The prompt grows with every document.** Cost per run grows with knowledge until #107.
- **Old sources are approximate:** a heading that matched a tool name of another Business, or a free-text source that wasn't a heading, stays as a section.

## Alternatives considered

- **Free text such as "Title › Heading":** no schema change, but still unchecked, and a renamed document breaks the link.
- **Document IDs in the prompt:** checkable, but long random strings the model copies less reliably, and they spend tokens.
- **A limit per document only:** doesn't bound the prompt when a Business adds many documents.

## Not decided here

Retrieval (#107), document versions, and ordering documents by hand.
