# Observability

The server emits one **wide event** per unit of work through [evlog](https://www.evlog.dev) ([ADR-011](../adr/0011-evlog-wide-events.md)). Code adds context to the running event; it never writes its own log line.

A wide event is for debugging. An **Event** in the glossary is a domain record in the `events` table, used for metrics. Don't mix them.

## What an event carries

| Source | Fields |
| --- | --- |
| evlog Hono middleware (`app.ts`) | `requestId`, `method`, `path`, `status`, `durationMs`, `level`, `timestamp`, `service`, `environment`, `error` |
| evlog oRPC middleware (`router.ts`) | `operation`: the procedure path, such as `system.ping` |
| `enrichWideEvent` (`wide-event.ts`) | lowers a 4xx to `warn` and drops `error.cause`, which holds the rejected input; adds `traceId` and `spanId` of the active span |
| Procedures | business context, set with `context.log.set(...)` |

`/health` is registered before the middleware, so it logs nothing.

## Adding context

- In a procedure, call `context.log.set({ ... })`. Key fields by the glossary noun: `conversation: { id }`, `ticket: { id, from, to }`, `agentRun: { id, decision }`.
- Log IDs, states, counts, and outcomes. Never log message bodies, names, knowledge text, prompts, AI output, or keys. `redact: true` masks emails, card numbers, and tokens, but not free text.
- A handled failure that the caller doesn't see goes on the event with `context.log.error(error, { ... })`, or `warn` when users are unaffected.
- Throw `ORPCError` for a refusal the caller should see. Its status decides the level.

## Background work

Each agent run and each outbox delivery gets its own wide event when that code lands:

- Start it with `createRequestLogger` from `evlog`, set `operation` (`agent_run`, `outbox_delivery`) and the record's ID, and `emit()` it in a `finally`.
- Shutdown logs one event, `operation: "shutdown"`, with `shutdown: { signal, outcome }`. A `deadline` outcome means requests were cut and is a warning.
- For an agent run, wrap the model with `createAILogger` from `evlog/ai` to record model, tokens, tool calls, and cost. Keep its `prompt`, `output`, and `toolInputs` capture off.

## Traces

The production image loads OpenTelemetry before the app (`src/instrumentation.ts`, [ADR-017](../adr/0017-opentelemetry-traces-in-jaeger.md)). It traces incoming HTTP requests (not `/health`), each oRPC procedure with its steps (`@orpc/otel`), `pg` queries, and outgoing `fetch`, and exports them to Jaeger.

- A wide event's `traceId` finds the same request in Jaeger.
- Background work starts its own root span, the same unit as its wide event.
- Span attributes follow the logging rule: IDs, states, counts, and outcomes only.
- The AI SDK records prompts and outputs by default. Register `@ai-sdk/otel` with `registerTelemetry`, and pass `telemetry: { functionId, recordInputs: false, recordOutputs: false }` on every call.
- Drizzle has no spans of its own (its tracing is compiled out). Queries show up through the `pg` instrumentation.
- `vp run dev` and tests don't load the SDK, so they need no Jaeger. Tests that need a span register a `NodeTracerProvider` (`apps/server/tests/app.test.ts`).

## Reading events

- **Development:** `vp run dev` prints each event, pretty, to the terminal.
- **Production:** `NODE_ENV=production` prints one JSON line per event to stdout. Filter by `requestId`, `operation`, `level`, or `traceId`. Traces are in Jaeger (see `infra/README.md`).
- **Tests:** call `initLogger({ silent: true, drain })` and assert on the drained events (`apps/server/tests/app.test.ts`).
