# ADR-011: One wide event per unit of work, with evlog

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- The server handles RPC calls from the console and both bots, and will run agent runs and outbox deliveries in the background (ADR-006, ADR-008).
- When an agent run misbehaves, the question is "what happened in this run": which conversation, which model, how many tokens, which tools, how it ended. Scattered log lines answer that badly.
- The deployment host is not decided (ADR-002), so logs must not depend on one vendor.
- The `events` table records domain events for metrics. Debug logs are a different thing and must not end up there.

## Decision

- **One wide event per unit of work:** each RPC request today; each agent run and each outbox delivery when they exist. Code adds fields to the running event; it never writes its own log line.
- **[evlog](https://www.evlog.dev)** builds the event. Its Hono middleware starts it per request, the logger reaches oRPC procedures as `context.log`, and its oRPC middleware adds `operation` (the procedure path).
- **Output is stdout:** pretty in development, JSON lines in production. No drain until a host is chosen.
- **Client errors (4xx) log as `warn`**, without the rejected input. Server errors (5xx) log as `error`.
- **Redaction is on** (`redact: true`), and message bodies, prompts, and AI output are never logged.

## Reasons

- **One event answers one question.** A failed agent run is one record with its conversation, model, tokens, and decision.
- **Built-in integrations.** evlog supports Hono, oRPC, and the AI SDK (`evlog/ai` records tokens, tool calls, and cost), which is the whole Tuntas stack.
- **Portable.** JSON on stdout works on any host; evlog drains (OTLP, Axiom, Loki, …) can be added later without changing call sites.
- **Known.** nesra-finance runs the same pattern on evlog.

## Consequences

- Every new kind of background work must open its own wide event. Work outside an event leaves no trace.
- Customer messages are personal data. A field that might hold free text needs a decision before it is logged.
- `console.log` stays only in process entry points (`main.ts`), for the startup line.

## Alternatives considered

- **pino:** fast and common, but it writes a line per call. Wide events would be a convention built by hand on top.
- **OpenTelemetry traces and logs:** the standard, but it needs a collector and a backend before it shows anything. evlog can export to OTLP later.
- **The `events` table:** it is for domain metrics, kept forever. Debug data would bloat it and mix two purposes.

## Not decided here

The log destination and retention (with the deployment host), and tracing.
