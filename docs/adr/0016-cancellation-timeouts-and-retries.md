# ADR-016: Cancellation, timeouts, and retries with platform primitives

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Effect's runtime interrupts work, releases resources on every exit path, and retries on a schedule. Tuntas doesn't use Effect (ADR-015), so it needs its own rules.
- The server will call slow, unreliable things: the model through OpenRouter (ADR-007), and Telegram and Discord through the outbox (ADR-006).
- An agent run has a timeout and up to 3 attempts with backoff. Pending work survives restarts because it lives in the database (ADR-008).
- On `SIGTERM`, `main.ts` stops the HTTP server. Nothing else hears about the shutdown yet.
- Lint already rejects unawaited promises (`typescript/no-floating-promises`, through Ultracite).

## Decision

- **One shutdown signal.** `main.ts` owns a root `AbortController` and aborts it on `SIGTERM` or `SIGINT`. Workers and loops receive its `signal` as a parameter.
- **Shutdown runs in a fixed order, within one deadline** (`apps/server/src/shutdown.ts`):
  1. Abort the root signal, so background work stops. HTTP requests don't get it, so they finish.
  2. Stop accepting connections and let requests in flight finish, closing idle keep-alive connections as they free up.
  3. After 6 s, cut the connections still open.
  4. Release resources (the pool, worker loops) from an `AsyncDisposableStack`, last registered first.
  5. Flush and shut down the OpenTelemetry SDK (ADR-017).
  6. Exit 0, or 1 if a request was cut. A timer exits 1 at 8 s whatever happens.
- **Every I/O call takes an `AbortSignal`.** That includes model calls, channel API calls, and `fetch`. A function that does I/O accepts `signal` and passes it on.
- **Every I/O call has a timeout:** `AbortSignal.any([shutdown, AbortSignal.timeout(ms)])`. The limits are named constants next to the call.
- **Cleanup uses `await using`.** A resource that must be released, such as a pool, a worker loop, or a lock, implements `Symbol.asyncDispose`. It is released on success, failure, and abort.
- **Two kinds of retry:**
  - **Within a call:** `Result.tryPromise` from better-result with `retry`. Retries are bounded and use exponential backoff with jitter. `shouldRetry` checks the tagged error, and the signal stops pending delays. The AI SDK's own retries count toward the model call's budget.
  - **Across restarts:** database state (ADR-008). Attempts are a column, not a loop in memory.
- **Concurrency:**
  - `Promise.all` (or `Result.allAsync`) for independent work that must all succeed.
  - `Promise.allSettled` (or `Result.partitionAsync`) when every item runs regardless of failures.
  - One run per conversation through `FOR UPDATE SKIP LOCKED` (ADR-008).
- **Scheduling** is the worker's sweep: a loop that sleeps between passes and stops on the shutdown signal. There is no cron library.
- **Candidates, added when first needed:**
  - [p-limit](https://github.com/sindresorhus/p-limit): to cap parallel calls, such as many outbox deliveries at once.
  - [p-queue](https://github.com/sindresorhus/p-queue): to respect a channel's rate limit.
  - [p-retry](https://github.com/sindresorhus/p-retry): to retry code that doesn't return a `Result`.
  - [cockatiel](https://github.com/connor4312/cockatiel): when a provider outage needs a circuit breaker.

## Reasons

- **Platform primitives are enough.** `AbortSignal.timeout`, `AbortSignal.any`, and `await using` are in Node 24. They cover Effect's interruption and scoped resources without a runtime.
- **One signal reaches everything.** A shutdown or a timeout stops a model call in flight, instead of leaving it running after nobody waits for it.
- **Retries stay bounded and visible.** A retry policy sits next to the call it retries, and attempts that must survive a restart are in the database.
- **No library before its use.** Each candidate solves a problem Tuntas doesn't have yet, and knip rejects unused dependencies.

## Consequences

- Signatures carry a `signal` parameter through services and adapters.
- Tests can pass an already-aborted signal or a short timeout to check the abort path without waiting.
- An aborted agent run leaves no partial writes, because its effects commit in one final transaction (ADR-008). It starts again after a restart.
- Graceful shutdown waits for in-flight work up to a deadline, then exits. Compose's `stop_grace_period` (10 s) must stay longer than that deadline (8 s).
- The server stops accepting connections while it drains, so Caddy answers new requests with an error until a new server is up. One instance means no zero-downtime deploy.

## Alternatives considered

- **Effect:** fibers, interruption, `Scope`, and `Schedule` in one model. Rejected in ADR-015.
- **RxJS for streams and scheduling:** powerful, but a second programming model. Async iterators and Web Streams cover streaming when it arrives.
- **A cron or job library** (croner, pg-boss): the sweep already exists (ADR-008), and pg-boss was rejected there.
- **A durable execution engine** (DBOS, the Workflow SDK): deferred by ADR-008 until tools have side effects.
