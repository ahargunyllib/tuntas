<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logos/tuntas-lockup-dark.svg">
    <img src="docs/brand/logos/tuntas-lockup.svg" alt="tuntas" width="240">
  </picture>
</p>

<p align="center"><strong>Support that sees it through.</strong></p>

---

Tuntas is an AI customer support platform for any kind of business. Customers keep talking to the business through the channels it already uses. The AI answers and investigates using the business's own knowledge and systems, and escalates to a human operator when it can't safely proceed. Operators handle escalations and approvals from a shared queue, with a summary of what the AI already did.

_Tuntas_ is Indonesian for "done, seen through to the end". The goal is to resolve issues, not just answer messages.

## Status

Early development. This is a learning project for AI engineering, not a commercial product.

## Docs

- [Product overview](docs/product.md): the problem, scope, and how the product works
- [Brand](docs/brand/BRAND.md): logo, colors, typography, and voice
- [Glossary](GLOSSARY.md): the domain terms
- [Architecture decisions](docs/adr/): why things are built the way they are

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
