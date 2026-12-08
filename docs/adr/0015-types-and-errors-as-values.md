# ADR-015: Types that carry evidence, and expected failures as values

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Effect gives a codebase parsed boundaries, typed errors, tagged unions, and exhaustive matching from one runtime. Tuntas wants those properties without adopting Effect.
- Zod already parses the contract input (ADR-004), the environment, and the agent's decision (ADR-008). Lint rejects `typeof` narrowing and `unknown` contracts (ADR-014).
- Services will fail in ways a caller must handle: a ticket that is already closed, a conversation that doesn't exist, a model that doesn't answer. With `throw`, those failures are invisible in the type, and only handlers turn them into `ORPCError` (backend architecture).
- IDs are `<prefix>_<nanoid>` strings (`packages/db/src/id.ts`). A `TicketId` passed where a `ConversationId` belongs still type-checks.

## Decision

- **Parse, don't validate.** Data from outside (RPC input, environment, channel updates, model output, `jsonb` payloads) is parsed with Zod where it enters. Code past the boundary trusts the types and never re-checks them.
- **Branded IDs.** Each ID kind gets a brand (`TicketId`, `ConversationId`, …). `createId` returns the brand, contract schemas parse it (`z.string().brand<"TicketId">()`), and Drizzle columns declare it (`$type<TicketId>()`). It lands with the first module that passes IDs between functions.
- **State as discriminated unions.** A value that can be in several states is a union on one literal field, so an impossible combination can't be written. The agent's decision (`action: "reply" | "escalate"`) is the model.
- **Exhaustive branching.** Branch on a union with `switch`. `typescript/switch-exhaustiveness-check` (on through Ultracite) fails the build when a new variant has no case.
- **Expected failures are values, with [better-result](https://better-result.dev).**
  - A function that can fail in a way its caller decides on returns `Result<T, E>`. `E` is a union of `TaggedError` classes, named in glossary terms (`TicketAlreadyClosed`).
  - Multi-step workflows compose with `Result.gen` (and `Result.await` when async). The first `Err` stops the workflow, and every possible error shows in the return type.
  - Bugs and broken invariants still throw. They are not part of `E`.
  - Pure, total functions return plain values.
  - The procedure handler is the only place that turns an error into an `ORPCError`, with an exhaustive `error.match({ … })`.
- **A Promise carries time, a Result carries the outcome.** Async code that can fail returns `Promise<Result<T, E>>`, and that promise never rejects for an expected failure.
  - A third-party promise (`pg`, `fetch`, the AI SDK, grammY, discord.js) is wrapped once, where Tuntas calls the library, with `Result.tryPromise`. Its `catch` maps the rejection to a `TaggedError`.
  - `try`/`catch` appears only inside those wrappers and in process entry points.
  - Promises are consumed with `await` or `Result.gen` + `Result.await`, never `.then`/`.catch` chains. Lint enforces this with `promise/prefer-await-to-then` (ADR-014).
- **Candidate, not adopted: [ts-pattern](https://github.com/gvergnaud/ts-pattern).** Add it when matching on nested or non-tagged data makes a `switch` hard to read. Until then, `switch` and `.match` cover it.

## Reasons

- **The type tells the whole story.** A caller sees what a service returns and how it can fail, and the compiler checks every failure is handled.
- **better-result** is small, has no dependencies, and fits this stack: `TaggedError` gives exhaustive `.match`, `Result.gen` reads like ordinary code, `Result.tryPromise` retries with a signal (ADR-016), and `Result.codec` accepts Standard Schema, which Zod implements.
- **Brands are cheap.** They cost nothing at runtime and catch the mix-ups that plain strings allow.
- **Parse once** means a value's type is its evidence, so lint can forbid ad-hoc checks (ADR-014).

## Consequences

- Services return `Result` or `Promise<Result>`. Callers have to handle or forward the error, which is more code than letting an exception fly.
- Agents must learn the better-result API. `docs/agents/backend-architecture.md` gets the handler pattern with the first module.
- `better-result` and the ID brands are added with the first module that uses them, not before (knip rejects unused code).
- A `Result` that crosses the wire is serialized deliberately (`Result.codec`) or mapped to an `ORPCError`. It is never returned raw from a procedure.

## Alternatives considered

- **Effect:** all of this plus concurrency, DI, and tracing in one runtime. It takes over every function signature and has a steep curve for a project that must stay explainable.
- **fp-ts:** the pre-Effect standard. Its author joined Effect, which presents itself as fp-ts's successor, so it gets no new development.
- **neverthrow:** the most used `Result` library. No tagged errors or exhaustive error matching, and long `andThen` chains are hard to read and debug.
- **A hand-rolled `{ ok, value } | { ok, error }`:** no dependency, but every helper (`gen`, `all`, retries, matching) would be written and tested by hand.
- **`throw` only:** the least code, but failures disappear from the types.
- **No Promises at all:** not possible. Every async API in Node and in Tuntas's libraries returns one, and so does every `async` function. Effect avoids them by describing work lazily and running it in its own runtime, which better-result doesn't do. What makes a Promise unsafe is its untyped rejection, and the wrapping rule above removes that.
