# Testing

Tests protect behavior worth keeping: the contract, domain rules, state transitions, and the invariants the database enforces. Use `/tdd` for test-first work.

## Layers

| Layer | How | Example |
| --- | --- | --- |
| Pure logic | Call the function. No I/O. | ID prefixes, decision parsing |
| Contract and server | Call the Hono app in memory through a client typed by the contract (`createApp()` + `RPCLink` with `app.fetch`). No port, no network. | `apps/server/tests/app.test.ts` |
| Database | Run against real PostgreSQL (`tuntas_test`). Never mock the database: constraints, partial unique indexes, and migrations are the point. | `packages/db/tests/schema.test.ts` |
| Outside services | Not called from tests. Telegram, Discord, and OpenRouter are replaced at the boundary Tuntas owns: the contract for a bot, the AI SDK model for the agent. |  |

Judging the quality of the AI's answers is evaluation, not testing. It gets its own setup.

## Write a test when it checks

- a contract: input validation, output shape, an error a client relies on;
- a domain rule or state transition, such as ticket states or when a conversation needs an agent run;
- a database invariant, such as one open conversation per customer and channel;
- a failure, retry, or regression path that matters.

Don't write tests that restate the type system, assert configuration constants, mock the database or fetch, or check trivial wiring.

Replace a dependency by passing it in, never with `vi.mock`: module mocks fail lint (`anti-slop/no-module-mocking`, [ADR-014](../adr/0014-anti-slop-lint-rules.md)).

## Placement

- Each app or package keeps its tests in its own `tests/` folder, named after the subject: `tests/<subject>.test.ts`.
- Import test APIs from `vite-plus/test`, not `vitest`.
- Name tests after behavior, in the glossary's terms: "allows one open conversation per customer and channel".

## Database tests

- Start PostgreSQL first: `vp run db:up`. Tests use `TEST_DATABASE_URL`, or the local `tuntas_test` database by default. CI runs a PostgreSQL service with the same database.
- A Vitest global setup (`packages/db/tests/reset-database.ts`, set in the root `vite.config.ts`) drops and migrates `tuntas_test` once per run, before any test file starts. Test files never reset the database themselves, because they run in parallel.
- Each test creates its own data with unique values (`crypto.randomUUID()`). Never assume an empty table or a test order.

## Running

- `vp test` runs every test; `vp test <path>` runs one file while you iterate.
- `vp run ready` runs format, lint, unused code, types, and tests, the same as CI. Run it before you push.
