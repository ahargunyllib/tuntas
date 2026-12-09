# Testing

Tests protect behavior worth keeping: the contract, domain rules, state transitions, and the invariants the database enforces. Use `/tdd` for test-first work.

## Layers

| Layer | How | Example |
| --- | --- | --- |
| Pure logic | Call the function. No I/O. | ID prefixes, decision parsing |
| Contract and server | Call the Hono app in memory through a client typed by the contract (`createApp()` + `RPCLink` with `app.fetch`). No port, no network. | `apps/server/tests/app.test.ts` |
| Database | Run against real PostgreSQL, in the checkout's test database. Never mock the database: constraints, partial unique indexes, and migrations are the point. | `packages/db/tests/schema.test.ts` |
| Outside services | Not called from tests. Telegram, Discord, and OpenRouter are replaced at the boundary Tuntas owns: the contract for a bot, the AI SDK model for the agent. |  |

Judging the quality of the AI's answers is evaluation, not testing: `vp run evaluate` runs the Test scenarios against the real model ([ADR-020](../adr/0020-evaluate-agent-runs-with-fixed-checks.md)).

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

- Start PostgreSQL first: `vp run db:up`.
- Each checkout gets its own test database, named after its path: `tuntas_test_<folder>_<hash>`. So worktrees running tests at the same time don't reset each other's tables. `TEST_DATABASE_URL` overrides it. `vp run ready` passes it through.
- Get the URL with `testDatabaseUrl()` from `@tuntas/db/testing`. Don't write the URL in a test.
- A Vitest global setup (`packages/db/tests/reset-database.ts`, set in the root `vite.config.ts`) creates the database if it is missing, then drops and migrates it once per run, before any test file starts. Test files never reset the database themselves, because they run in parallel.
- CI runs a PostgreSQL service, and the global setup creates the test database there the same way.
- A removed worktree leaves its database behind. List them with `docker compose exec postgres psql -U tuntas -l`, and drop one with `dropdb`.
- Each test creates its own data with unique values (`crypto.randomUUID()`). Never assume an empty table or a test order.

## Running

- `vp test` runs every test; `vp test <path>` runs one file while you iterate.
- `vp run ready` runs format, lint, unused code, types, and tests, the same as CI. Run it before you push.
