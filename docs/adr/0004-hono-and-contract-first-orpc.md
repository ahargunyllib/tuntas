# ADR-004: Hono and contract-first oRPC for the API

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- The server is the only app with state (ADR-003). The console and both bots call it.
- ADR-003 makes the RPC contract in `packages/contracts` the adapter interface: clients depend on the contract, never on `apps/server`.
- Bots receive outgoing messages through a stream they open to the server.
- Data from outside is validated at runtime (ADR-001).
- Later, outside callers need plain HTTP endpoints, for example a business sending a signed customer identity.

## Decision

- **Hono 4** on Node (`@hono/node-server`) is the HTTP server.
- **oRPC, contract-first.** `packages/contracts` defines each procedure with input and output schemas (`@orpc/contract`). The server implements the contract (`@orpc/server`). The console and the bots call it through a client typed by the contract alone (`@orpc/client`).
- oRPC is mounted in Hono under `/rpc`. Other routes, such as the health check and later public endpoints, are plain Hono routes.
- Streams use oRPC event iterators over HTTP.
- **Zod** is the schema library, for the contract and every other runtime validation.
- No Effect.

## Reasons

- **Contract-first keeps the dependency direction of ADR-003.** The contract package has no server code, so a bot can't reach into the server by accident.
- **Both ends are validated.** oRPC checks inputs and outputs against the contract at runtime, as ADR-001 requires.
- **Streams are built in.** Event iterators carry outgoing messages to the bots without a separate WebSocket server.
- **Hono speaks Web-standard `Request` and `Response`**, so oRPC's fetch handler plugs in directly, and Hono stays small.
- **One schema library for RPC and AI.** The MCP SDK and LLM provider SDKs describe tool inputs with Zod.
- **OpenAPI is available later** from the same contract (`@orpc/openapi`), for outside callers.
- **Hono 4, not 5.** Hono 5.0 was released on 2026-12-08. We move once it has settled.

## Consequences

- Every procedure is written twice: in the contract, then in the server. Type checking fails when the server is missing an implementation.
- oRPC is younger than tRPC, with a smaller ecosystem. The schemas are plain Zod, so they survive a switch.
- The RPC wire protocol is oRPC's own. Outside callers get Hono routes or OpenAPI endpoints instead.

## Alternatives considered

- **tRPC:** the most mature option, but client types come from the server's router (`typeof appRouter`), so the bots and the console would import from `apps/server`.
- **Hono RPC (`hc`):** same problem. Client types come from the server app's type.
- **Effect (HttpApi and RPC):** schema, RPC, typed errors, and retries in one system. But it changes how all the TypeScript is written, it would compete with AI engineering for learning time, and v4 has been stable only since September 2026.
- **Elysia:** built for Bun, which ADR-002 rules out.

## Not decided here

The procedures of the adapter interface, authentication for the console and the bots, and the public endpoints.
