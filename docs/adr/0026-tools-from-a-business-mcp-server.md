# ADR-026: Tools from a Business's MCP server

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

- A Business may already run an MCP server for its systems. `docs/product.md` (Section 7) lets Tools come from it, with the Risk level and identity rule still set by the Business.
- ADR-021 started with HTTP Tools only. Every call path, Approvals (ADR-025) included, reads a Tool row.
- An MCP server can change its tool list at any time, and its input schemas can be any JSON Schema.
- An MCP server is another outside endpoint with secret headers, so ADR-022's rules apply to it.

## Decision

- **Streamable HTTP only,** through the official client SDK (`@modelcontextprotocol/client`). The URL follows ADR-022: http or https, public addresses only, checked again on every connection, no redirects.
- **An MCP server is a row in `mcp_servers`:** a name unique in the Business, a URL, and secret headers encrypted as in ADR-022, bound to the server's ID.
- **Its tools are a snapshot.** Adding the server, and each Refresh, calls `tools/list` and stores every listed tool as a Tool row with `source = 'mcp'`. Refresh updates descriptions and input schemas, adds new tools, and deletes tools the server no longer lists. It keeps the Risk levels already set.
- **An MCP Tool starts without a Risk level and isn't offered to the AI** until a Business admin sets one. A Business decides what each Tool may do, never the server.
- **Only flat input schemas are supported:** an object of string, number, integer, or boolean fields, as for HTTP Tools. Any other schema is stored as unsupported: the Tool is shown, but it can't get a Risk level.
- **A name already used in the Business is skipped** and reported, and so is a name a model can't take. Names get no automatic prefix.
- **Each call opens its own connection:** connect, `tools/call`, close, within the 10-second Tool timeout. It sends the same headers as an HTTP Tool: the secret headers, `Tuntas-Customer-Ref` when the Tool needs a verified identity, and `Idempotency-Key` for an approved call.
- **The result is the text blocks joined,** cut to the same length as an HTTP result. `isError`, a protocol error, or a timeout is a failed Tool call. An MCP call has no HTTP status.
- **Simulated Businesses keep their HTTP mock APIs.** Tests use a stub MCP server.

## Reasons

- **A snapshot keeps one Tool row for every source,** so the Agent run, Tool calls, Handoff summaries, and Approvals don't know where a Tool came from. Listing tools in every run would add a round trip and let a server change what the AI may do.
- **A Risk level from the Business, not from MCP tool annotations,** because annotations are hints from the server, and ADR-021 makes the Business responsible for what the AI may do.
- **Flat schemas only,** because the console shows and checks them, and the model calls them reliably. Supporting nested schemas is a separate change to every Tool.
- **Skipping a duplicate name** keeps names stable. A prefix would rename a Tool that a Business already described in its knowledge.
- **A connection per call** avoids session state across Agent runs and server restarts. A call is rare enough to afford the handshake.

## Consequences

- **A tool added on the MCP server stays unknown** until a Business admin presses Refresh, and stays unused until it gets a Risk level.
- **A tool removed from the MCP server keeps working** until the next Refresh, and then fails as a call to the server.
- **Refresh deletes a Tool row** the server no longer lists. Its past Tool calls and Approvals keep the Tool's name.
- **Each call pays for an MCP handshake** (`initialize`, then `tools/call`) within the same 10-second timeout.
- **Only text results reach the AI.** Images, resources, and structured content are dropped.

## Alternatives considered

- **List tools at the start of every Agent run:** always fresh, but slower, fails a run when the server is down, and lets a server add Tools the Business hasn't reviewed.
- **The stdio or SSE transports:** stdio would run a Business's code on Tuntas; SSE is deprecated in MCP.
- **Read the Risk level from MCP tool annotations** (`readOnlyHint`, `destructiveHint`): the server would decide what the AI may do.
- **Prefix MCP tool names with the server name:** avoids collisions but renames Tools.
- **A long-lived connection per server:** faster calls, but session state to keep and recover.

## Not decided here

Automatic refresh, OAuth for MCP servers, nested input schemas, and MCP resources or prompts.
