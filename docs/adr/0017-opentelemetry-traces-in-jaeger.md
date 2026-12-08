# ADR-017: OpenTelemetry traces, stored in Jaeger on the VPS

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- ADR-011 logs one wide event per unit of work and left tracing undecided. ADR-008 did the same.
- A wide event says what happened in a unit of work. It doesn't say where the time went: the database, the model, or the channel API.
- An agent run crosses several of those calls, and a customer message crosses processes: bot → server → outbox → bot.
- Everything runs on one VPS with Docker Compose (ADR-013). Customer messages are personal data and are never logged (ADR-011).

## Decision

- **Instrument with the OpenTelemetry Node SDK**, starting with the server. The bots join when they do work worth tracing.
  - It loads before the app with `node --import`, so ESM modules are patched. Third-party packages stay unbundled, as they already are.
  - Auto-instrumentation covers HTTP (incoming RPC calls), `pg`, and `undici` (`fetch` to OpenRouter and the channel APIs). Trace context crosses processes in the `traceparent` header.
  - The AI SDK records model spans with `experimental_telemetry`, with `recordInputs` and `recordOutputs` off.
  - Each background unit of work (an agent run, an outbox delivery) is a root span, the same unit as its wide event.
- **Logs link to traces.** The wide event records `traceId`. Logs stay on stdout with evlog (ADR-011), and Jaeger stores only traces.
- **Export OTLP over HTTP** to `jaeger:4318` on the Compose network. Without `OTEL_EXPORTER_OTLP_ENDPOINT`, the SDK exports nothing, so tests and local runs need no Jaeger.
- **Jaeger v2 all-in-one** runs as a Compose service, with Badger storage on a volume and a fixed retention.
- **The Jaeger UI is not public.** It binds to `127.0.0.1:16686` on the host and is opened through an SSH tunnel (`ssh -L 16686:localhost:16686`). Caddy doesn't route to it.
- **Sample every trace.** Traffic is a demo's worth (ADR-013).
- **Span attributes follow the logging rule:** IDs, models, token counts, and statuses only. No message bodies, prompts, or AI output.

## Reasons

- **OpenTelemetry is the standard.** The instrumentation doesn't depend on Jaeger. Moving to another backend is a change of endpoint.
- **Jaeger is light and self-contained.** One container, no extra database, and the data stays on the VPS with the rest of the personal data.
- **An SSH tunnel needs no new secret** and adds no public attack surface. SSH is already the only way into the host.
- **A trace and a wide event per unit** mean one ID leads from "what happened" to "where the time went".

## Consequences

- ADR-013 said only Caddy publishes ports. The Jaeger UI is a second published port, bound to loopback, so it is still unreachable from outside.
- Jaeger uses memory and disk on the shared VPS. The retention caps the disk use.
- Badger storage works for a single instance only. More than one host would need another storage backend.
- Instrumentation adds startup time and a small overhead per call.
- Traces are lost if the volume is lost. They aren't backed up.

## Alternatives considered

- **Grafana Cloud's free tier:** traces, logs, and metrics without running anything. But personal data leaves the VPS, and Tuntas would depend on a vendor.
- **SigNoz or a self-hosted Grafana stack (Tempo, Loki, Grafana):** complete, but each needs several containers and far more memory than a small VPS has.
- **Wide events only:** no spans, so the time inside a unit of work stays invisible.
- **A public UI behind Caddy with basic auth:** convenient, but it adds a credential and an internet-facing login.

## Not decided here

Metrics, alerting, and the bots' instrumentation.
