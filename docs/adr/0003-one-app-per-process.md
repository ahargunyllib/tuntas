# ADR-003: One workspace, one app per process

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Tuntas runs several processes (ADR-002): an HTTP server, a Discord bot, a Telegram bot, and a web app for business admins. Later come mock APIs for the simulated businesses and a runner for test scenarios.
- The product promises that the customer and operator sides are channel-agnostic. The core must not depend on Telegram or Discord.
- The repository is already a Vite+ pnpm workspace (`apps/*`, `packages/*`, `tools/*`) with one lint, format, test, and CI setup.
- One person builds and maintains it.

## Decision

One workspace, with one app per process:

```text
apps/
├── console/        # web app for business admins: React SPA with TanStack Router
├── server/         # HTTP and RPC API, AI agent, tickets, scheduled jobs
├── discord-bot/    # operator channel adapter
└── telegram-bot/   # customer channel adapter
packages/
└── contracts/      # the RPC contract and the domain types it carries
```

- **Bots are clients of the server.** A bot sends incoming channel events to the server, and receives outgoing messages through a stream it opens to the server. The server never calls a bot.
- **The contract is the adapter interface.** A new channel is a new app that implements the contract, with no change to the server.
- **The server owns all state.** A bot keeps nothing that has to survive a restart.
- **Scheduled jobs run in the server**, driven by database state (for example, a periodic query for tickets Resolved more than N days ago), not by in-memory timers. The server runs as one replica.
- **A package is created only when code has a second consumer**, or owns tooling that runs on its own, such as the database schema and migrations (ADR-005). Until then, the code lives in the app that uses it.
- The template `apps/website` and `packages/utils` are removed.
- Later: `apps/sim` serves the simulated businesses' mock APIs as its own process, so the platform calls it over HTTP like a real business system. The test-scenario runner goes in `tools/`.

## Reasons

- **A network boundary enforces channel-agnostic design.** Every channel reaches the server through the same contract, so the core can't depend on a channel by accident.
- **The Discord gateway survives server deploys**, and a bot crash doesn't take the server down.
- **Bots don't need to be reachable.** They only open connections, so they can restart freely and nothing routes traffic to them.
- **The workspace fits several deployables** that share the contract and one toolchain. One pull request can change the contract and every app that uses it.
- **Packages on demand** avoid freezing interfaces before the first slice shows what they should be.
- **Jobs act on tickets the server owns.** A separate worker would be one more deployable with no benefit at one replica.

## Consequences

- **Channel events cross the network.** The server treats incoming events as idempotent, keyed by the channel's own message or update ID. Outgoing messages are stored before they are sent, so a disconnected bot gets them when it reconnects.
- **Four apps to build, containerize, and run** from the start.
- **The server can't scale to more replicas** until jobs take a lock.
- **The agent shares the server process** with the API. Long LLM calls are I/O, so this is fine at this scale.

## Alternatives considered

- **One process for the server and both bots:** simplest to run, but the channel boundary would be a convention only, and every server deploy would drop the Discord gateway.
- **Telegram through a webhook in the server:** no extra process, but Telegram becomes a special case next to Discord, and local development needs a public HTTPS URL.
- **A package per module from the start** (core, each adapter): dependencies enforce the boundaries, but the interfaces aren't known yet, and every change would touch several packages.
- **A single package without a workspace:** there are several deployables already.
- **A separate worker for jobs:** needed only once the server runs more than one replica.
- **Naming the web app `dashboard` or `web`:** "dashboard" suggests metrics only, and "web" names the technology. "console" covers knowledge, configuration, metrics, and a possible web inbox for operators later.

## Not decided here

The HTTP and RPC framework and transport, the details of the adapter interface, the database, and deployment.
