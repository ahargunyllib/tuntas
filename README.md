<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logos/tuntas-lockup-dark.svg">
    <img src="docs/brand/logos/tuntas-lockup.svg" alt="tuntas" width="240">
  </picture>
</p>

<p align="center"><strong>Support that sees it through.</strong></p>

<p align="center">
  <a href="https://github.com/ahargunyllib/tuntas/actions/workflows/ci.yml"><img src="https://github.com/ahargunyllib/tuntas/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://tuntas.ahargunyllib.dev"><img src="https://img.shields.io/badge/live-tuntas.ahargunyllib.dev-1f7a55" alt="Live"></a>
</p>

---

Tuntas is an AI customer support platform for any kind of business. Customers keep talking to the business through the channels it already uses. The AI answers and investigates using the business's own knowledge and systems, and escalates to a human operator when it can't safely proceed. Operators handle escalations and approvals from a shared queue, with a summary of what the AI already did.

_Tuntas_ is Indonesian for "done, seen through to the end". The goal is to resolve issues, not just answer messages.

> **Status:** early development. A learning project for AI engineering, not a commercial product. It runs at [tuntas.ahargunyllib.dev](https://tuntas.ahargunyllib.dev) with three fictional businesses.

## What it does

| Who | Where | What they do |
| --- | --- | --- |
| Customers | Telegram | Ask questions, check orders or bookings, link their account to verify who they are |
| The AI | Inside Tuntas | Answers from the business's knowledge, calls the business's tools, replies or escalates |
| Operators | Discord, one thread per ticket | Claim tickets, reply to the customer, approve or reject actions the AI proposed |
| Business admins | The web console | Manage knowledge and tools, read conversations, see metrics |

What the AI may do depends on the risk of each tool, and code enforces it, not the prompt:

- **Read** and **safe write** tools (look up an order, resend a receipt) run on their own.
- Tools on **personal data** are offered only after the customer links their account.
- **Needs approval** tools (refund, cancel) only propose the call. The AI escalates, and the ticket's owner approves or rejects it in Discord.

Three simulated businesses run on the same platform with only configuration: an online home goods store (Rumah Rapi), an invoicing SaaS (Tagihin), and an outpatient clinic (Klinik Sehat Sentosa). See [`packages/simulation`](packages/simulation).

## Screenshots

These come from real agent runs on Rumah Rapi with Claude Haiku 5.5. Customers write in Indonesian, so the AI answers in Indonesian.

**A reply.** A verified customer asks where their order is. The AI looks it up with the `lihat_status_pesanan` tool, answers with the courier's note, and names the knowledge section it used.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/console-conversation-dark.png">
  <img src="docs/images/console-conversation-light.png" alt="A conversation where the AI answers an order status question and names its source">
</picture>

**An escalation that needs approval.** A customer asks to cancel an order. Cancelling is a needs-approval tool, so the AI proposes the call, tells the customer the team will review it, and opens a ticket. The handoff summary tells the operator why, what to do next, and which tool waits for approval.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/console-ticket-dark.png">
  <img src="docs/images/console-ticket-light.png" alt="A ticket with the conversation on the left and the AI's handoff summary on the right">
</picture>

**Knowledge.** The AI answers only from this, and names the source it used. Tuntas checks it for conflicts after every change, and groups questions that keep getting escalated into suggested Q&A entries, next to how operators answered them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/console-knowledge-dark.png">
  <img src="docs/images/console-knowledge-light.png" alt="The Knowledge page with suggested Q&A entries built from escalated tickets">
</picture>

**Tools.** Endpoints in the business's own systems, plain HTTP or from its MCP server. Each one declares its risk level and whether the customer must be verified.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/console-tools-dark.png">
  <img src="docs/images/console-tools-light.png" alt="The Tools page listing four tools with their risk levels">
</picture>

## Architecture

One app per process, each in its own container on a single VPS ([ADR-003](docs/adr/0003-one-app-per-process.md), [ADR-013](docs/adr/0013-single-vps-with-ansible-and-compose.md)). The channel bots hold no logic: they turn platform events into RPC calls and run the commands the server sends back ([ADR-006](docs/adr/0006-channel-adapter-interface.md)).

```mermaid
flowchart LR
    customer([Customer]) <--> telegram[telegram-bot<br/>grammY]
    operator([Operator]) <--> discord[discord-bot<br/>discord.js]
    admin([Business admin]) <--> console[console<br/>React + TanStack Router]

    subgraph vps [Single VPS, Docker Compose, Caddy in front]
        telegram -- "receiveMessage" --> server
        discord -- "claim, reply, approve" --> server
        server -- "outbox commands" --> telegram
        server -- "outbox commands" --> discord
        console -- "oRPC" --> server

        server[server<br/>Hono + oRPC<br/>agent runs, tickets, jobs]
        server <--> db[(PostgreSQL<br/>Drizzle)]
        server -. "traces" .-> jaeger[Jaeger]
    end

    server -- "Claude Haiku 5.5" --> openrouter[OpenRouter]
    server -- "tool calls" --> business[Business systems<br/>HTTP tools or MCP server]
```

- **The database is the queue.** A conversation needs an agent run when it has a customer message newer than its last run. A worker picks it up with `FOR UPDATE SKIP LOCKED`; no Redis, no in-memory queue ([ADR-008](docs/adr/0008-agent-runs-from-database-state.md)).
- **Replies go through an outbox.** The reply, its outbox command, and the end of the run are written in one transaction, so a restart never sends a reply twice. Each bot receives one command at a time, in order, and acknowledges it.
- **Observability:** one wide log event per unit of work with evlog, and OpenTelemetry traces in Jaeger, without prompts or customer text ([ADR-011](docs/adr/0011-evlog-wide-events.md), [ADR-017](docs/adr/0017-opentelemetry-traces-in-jaeger.md)).

## How an agent run works

```mermaid
flowchart TD
    msg[Customer message saved] --> wait{Quiet for 3 s?}
    wait -- "no, more messages" --> wait
    wait -- yes --> lock[Worker locks the conversation]
    lock --> prompt["Build the prompt<br/>cached prefix: instructions, rules, tools, knowledge<br/>then: this conversation's messages"]
    prompt --> loop["generateText with the allowed tools<br/>up to 5 tool steps"]
    loop --> tool{Tool call?}
    tool -- "read or safe write" --> call[POST to the business's endpoint<br/>10 s timeout, Idempotency-Key] --> loop
    tool -- "needs approval" --> propose[Record the proposed call] --> loop
    tool -- send-decision --> decision{Decision}
    decision -- reply --> reply[Save reply + outbox command<br/>in one transaction]
    decision -- escalate --> ticket[Open a ticket with a handoff summary<br/>and the tool calls that ran]
    loop -- "error, timeout, or no valid decision" --> retry{Attempt < 3?}
    retry -- yes --> prompt
    retry -- no --> unavailable[Escalate: AI unavailable]
```

- **The decision is a tool call.** Every run ends with `send-decision`, `reply` or `escalate`, validated with Zod. The model's free text never reaches the customer ([ADR-031](docs/adr/0031-the-decision-is-a-tool-call.md)).
- **No retrieval.** The prompt holds the whole knowledge document, behind a prompt-cache breakpoint that stays byte-stable across runs ([ADR-034](docs/adr/0034-cache-the-agent-run-prompt-prefix.md)).
- **The handoff summary** tells the operator what the customer wants, what the AI checked, why it escalated, and a suggested plan. Tuntas adds the tool calls from what ran, not from what the model says ran ([ADR-021](docs/adr/0021-tool-calls-inside-an-agent-run.md)).
- **After an escalation the AI steps back** for the rest of the conversation. Only operators resolve tickets ([ADR-018](docs/adr/0018-no-agent-runs-after-a-ticket.md)).
- **Every run is recorded** in `agent_runs`: model, tokens, cost of every attempt, duration, and decision.

## Evaluation

Each simulated business has Test scenarios: a conversation, the expected decision, and facts the reply must or must not state. `vp run evaluate` runs them against the real model and checks them with fixed rules, not an LLM judge ([ADR-020](docs/adr/0020-evaluate-agent-runs-with-fixed-checks.md)). Each scenario runs 3 times and passes only if every run passes. The report has cost, cache hits, and median and p95 latency, and `--compare latest` shows what changed.

```bash
OPENROUTER_API_KEY=... vp run evaluate --business Tagihin --repeat 1 --max-cost 0.05
```

## Stack

TypeScript on Node 24 · Vite+ monorepo · Hono + oRPC · PostgreSQL + Drizzle · AI SDK + OpenRouter (Claude Haiku 5.5) · MCP client · grammY · discord.js · React + TanStack Router + Query · Better Auth · evlog + OpenTelemetry + Jaeger · Docker Compose + Caddy + Ansible

Every choice has an ADR in [`docs/adr/`](docs/adr/).

## Docs

- [Product overview](docs/product.md): the problem, scope, ticket states, and AI boundaries
- [Roadmap](docs/roadmap.md)
- [Glossary](GLOSSARY.md): the domain terms
- [Architecture decisions](docs/adr/): why things are built the way they are
- [Brand](docs/brand/BRAND.md): logo, colors, typography, and voice

## Development

A Vite+ monorepo with one app per process ([ADR-003](docs/adr/0003-one-app-per-process.md)).

| Path | What |
| --- | --- |
| `apps/console` | Web app for business admins (React, TanStack Router) |
| `apps/server` | HTTP and RPC API (Hono, oRPC), the AI agent, tickets, scheduled jobs |
| `apps/discord-bot` | Operator channel adapter |
| `apps/telegram-bot` | Customer channel adapter |
| `apps/mock-api` | The Simulated Businesses' Mock APIs, served over HTTP like a real Business's system |
| `packages/contracts` | `@tuntas/contracts`, the RPC contract between the server and its clients |
| `packages/db` | `@tuntas/db`, the PostgreSQL schema, migrations, and client (Drizzle) |
| `packages/simulation` | `@tuntas/simulation`, the three Simulated Businesses, their Knowledge documents, Test scenarios, and Mock API data |
| `infra` | Ansible that provisions the production VPS ([ADR-013](docs/adr/0013-single-vps-with-ansible-and-compose.md)) |

Install the [Vite+ CLI](https://viteplus.dev/guide/) (`vp`) and Docker, then:

```bash
vp install        # install dependencies and the pre-commit hook
vp run db:up      # start PostgreSQL (compose.yaml); tests need it too
vp run db:migrate # apply migrations to the local database
vp run db:seed    # add or update the three Simulated Businesses and their Tools (local databases only; see packages/simulation)
vp run db:keys    # create the business if there is none, and print new channel connection keys
vp run dev        # run every app in watch mode (the console proxies /rpc to the server on :3000)
vp run evaluate   # run the Test scenarios against the real model (needs OPENROUTER_API_KEY, db:seed, and the Mock API from dev)
vp run ready      # format, lint, unused code, types, and tests (same as CI)
vp run build      # build every app
```

After changing the schema in `packages/db/src/schemas/`, generate its migration and commit it:

```bash
vp run db:generate --name add_ticket_notes
```

The pre-commit hook runs `vp check --fix` on staged files.

To run the production images locally (every app, PostgreSQL, and Caddy on https://localhost), stop `db:up` first, then:

```bash
POSTGRES_PASSWORD=dev docker compose -f compose.prod.yaml up --build
```

How changes are checked and shipped: [docs/engineering/releases.md](docs/engineering/releases.md).
