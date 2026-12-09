# ADR-028: Import knowledge from website URLs and files

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

- `docs/product.md` (Section 7) builds a Business's knowledge from website URLs and document uploads, not only text typed into the console (#104).
- ADR-027 made knowledge many Markdown documents with a Knowledge limit. The AI cites a document's headings as sections.
- Fetching a URL a Business admin types is a server-side request to an outside address, the same risk ADR-022 handles for Tools.

## Decision

- **An import becomes an ordinary Knowledge document** with origin `url` (and its `sourceUrl`) or `upload` (and its `fileName`). Only the extracted text is stored. A Business admin can edit and remove it like any other.
- **A URL import reads one page.** It doesn't follow links or crawl.
  - The address follows ADR-022: https only, a public address checked when it resolves. A redirect is followed up to 3 times, and each hop is checked again.
  - It needs an HTML response of at most 2 MB, within 15 seconds.
  - `@mozilla/readability` on a `linkedom` document picks the main text. `turndown` turns it into Markdown with `#` headings.
  - The title is the page's title, else its host.
- **An upload is a PDF, Markdown, or plain text file** of at most 5 MB, sent as a `File` through oRPC. `unpdf` extracts a PDF's text; Markdown and text are kept as they are. The title is the file name without its extension.
- **Imports run inside the request.** No background job. A failure is a typed error: not allowed, unreachable, unsupported, empty, or over the Knowledge limit.

## Reasons

- **Readability and turndown** drop navigation, scripts, and footers, and keep headings, so the AI can name sections of an imported page.
- **linkedom** is a small DOM that is enough for Readability, without jsdom's size.
- **unpdf** wraps pdf.js for Node without native dependencies.
- **Inside the request** is enough for one page or one file of a few MB, and the console shows the result or the error at once.
- **The Tool HTTP client's rules** already stop requests to private addresses. Reusing them keeps one place for that rule.

## Consequences

- **A page rendered by JavaScript imports little or nothing.** The admin gets an empty-source error and can paste the text instead.
- **PDF text has no headings,** so the AI cites the document without a section until an admin adds headings.
- **Nothing refreshes an import.** To update it, remove it and import again.
- **http URLs are refused in production,** like Tool endpoints.

## Alternatives considered

- **A reader service** (Jina Reader, Firecrawl): handles JavaScript pages, but sends a Business's URLs to another company and adds a paid dependency.
- **jsdom:** a fuller DOM, but much heavier for the same result.
- **A background import job:** needed for crawling or large files, which aren't in scope.
- **Storing the original file:** lets a Business download it again, but needs blob storage on the VPS (ADR-013) for little gain.

## Not decided here

Crawling a site, refreshing imports, DOCX files, and OCR for scanned PDFs.
