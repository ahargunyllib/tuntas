# Backend architecture

These rules apply to `apps/server/src`. The server is the only app with state (ADR-003); it implements the oRPC contract from `@tuntas/contracts` on Hono (ADR-004).

## Source layout

```text
apps/server/src/
├── main.ts           # process entry: parse env, start the server, shut down
├── instrumentation.ts # loaded with --import before main.ts: OpenTelemetry (ADR-017)
├── app.ts            # Hono composition root: middleware, /health, the RPC handler
├── orpc.ts           # the implementer: implement(contract) with shared middleware
├── router.ts         # joins the module routers into the contract implementation
├── modules/
│   └── <module>/     # one domain area, named by its glossary noun: tickets, conversations, agent-runs
│       ├── router.ts       # procedure handlers for this module's part of the contract
│       ├── service.ts      # multi-step workflows and transactions
│       ├── repository.ts   # non-trivial or reused queries
│       └── policy.ts       # pure rules, such as ticket state transitions
└── shared/           # code several modules need; a dependency leaf
```

- Organize by module, never by layer: no global `handlers/`, `services/`, or `repositories/`.
- A module earns its files. A thin module may be only `router.ts`; add `service.ts`, `repository.ts`, or `policy.ts` when a responsibility appears.
- `shared/` never imports from `modules/`.
- A module calls another module's service, never its repository.

## Request flow

```text
procedure handler (router.ts) → service → repository → @tuntas/db
                                     └→ policy (pure)
```

- **Handler**: the contract already validated the input. The handler calls a service or repository, adds business context to the wide event (`context.log.set`), and turns a domain failure into an `ORPCError`. No raw queries, no multi-step workflows.
- **Service**: owns workflows that touch more than one record or need a transaction. For example, an agent run writes the reply, its outbox command, and the end of the run in one transaction (ADR-008). It takes explicit dependencies (`db`, a transaction), never the oRPC context.
- **Repository**: queries that are non-trivial or used twice. Each function takes `db` or a transaction. Don't wrap a single obvious query.
- **Policy**: deterministic rules with no I/O, the first place to test (see [testing](testing.md)).
- Only handlers know about `ORPCError` and HTTP status.

## Row locks

- Lock a Ticket before its Conversation, so a Customer Message and an Operator's reply on the same Ticket never deadlock.
- Closing a Ticket locks the Ticket, then closes its Conversation. A Customer Message that finds its Conversation closed meanwhile starts a new one.
- An Escalation locks the Conversation before it opens the Ticket. A Customer Message that arrives meanwhile then either finds the Ticket and posts itself to the thread, or is committed first and posted by the Escalation.

## Expected failures

A service returns `Result<T, E>` from better-result when its caller decides what a failure means (ADR-015). The errors are `TaggedError` classes in the module's `errors.ts`, named in glossary terms. The handler maps them with an exhaustive `match` onto the contract's errors:

```ts
const claimed = await claimTicket(
  context.db,
  context.connection,
  input.threadId,
  input.operator
);

if (claimed.isErr()) {
  throw claimed.error.match({
    TicketNotFound: () => errors.TICKET_NOT_FOUND(),
    TicketAlreadyClaimed: ({ ticketNumber, ownerName }) =>
      errors.TICKET_ALREADY_CLAIMED({ data: { ticketNumber, ownerName } }),
  });
}
```

## Process lifecycle

- Await all work needed for a correct response.
- Background work (agent runs, outbox delivery, idle-close and auto-resolve jobs) is driven by database state (ADR-008). A handler writes the state and wakes the worker; it never starts a promise it doesn't await.
- Each background unit of work opens its own wide event (see [observability](observability.md)).
- `main.ts` parses `process.env` with Zod once and passes values down. Modules never read `process.env`.
- On `SIGTERM`, stop accepting requests. An unfinished agent run starts again after a restart (ADR-008).

## Audit

Run these after changing the server's structure:

```bash
# Handlers don't build queries.
rg -n '\.(select|insert|update|delete)\(' apps/server/src/modules -g 'router.ts'

# shared/ stays a dependency leaf.
rg -n 'modules/' apps/server/src/shared

# Only the entry point reads the environment or writes to the console.
rg -n 'process\.env|console\.' apps/server/src -g '!main.ts'

vp run ready
```
