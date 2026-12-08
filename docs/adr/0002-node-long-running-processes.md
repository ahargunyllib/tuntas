# ADR-002: Run on Node.js 24 as long-running processes

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

ADR-001 chose TypeScript. This decides what runs it and how.

- The Discord bot must keep a gateway WebSocket open to receive the messages operators type in ticket threads.
- The Telegram bot receives updates by long polling or a webhook.
- Jobs such as auto-resolve, auto-close, and the unclaimed-ticket reminder run on a schedule.
- An AI turn calls an LLM and tools, and can take tens of seconds.
- The repository toolchain (Vite+, Vitest, CI) already runs on Node.
- Learning basic DevOps is one of the project's goals.

## Decision

- **Node.js 24 LTS** for every server-side app. The version lives in `.node-version`, and `@types/node` follows its major.
- Apps run as **long-running processes in containers, deployed with Docker Compose**. No serverless or edge runtime.
- **Each server-side app is built with `vp pack`** (tsdown) into one JavaScript bundle, with workspace packages bundled in. Production runs `node dist/main.mjs`. In development, `vpx --watch src/main.ts` runs the source directly.

## Reasons

- **A persistent connection rules out serverless.** The Discord gateway needs a process that stays up. On a serverless platform, operators would have to reply through slash commands instead of typing in the thread.
- **One runtime.** The toolchain and the apps both run on Node. Bun would add a second runtime next to the one Vite+ manages.
- **Libraries target Node first:** Discord and Telegram libraries, the MCP SDK, and LLM provider SDKs.
- **Speed is not the bottleneck.** The work is I/O-bound, and LLM latency (seconds) dominates.
- **Node 24 is supported until April 2028** (maintenance LTS since October 2026), longer than this project needs. It is also the Node the development machine already runs. Moving to 26 means bumping `.node-version` and `@types/node` together.
- **A build step gives one artifact per app.** The image ships compiled JavaScript, not TypeScript sources and workspace links. It is the same toolchain that builds the console (`vp build`), and all TypeScript syntax is allowed.
- **Docker Compose** describes every process and the database in one file, runs the same way locally and on a server, and teaches the deployment basics on purpose.

## Consequences

- **Each bot runs as one instance.** The Discord gateway and Telegram long polling allow one consumer per bot token.
- **Processes restart.** Each one shuts down cleanly on `SIGTERM`, and scheduled work lives in the database, not in memory.
- **We run the servers ourselves:** TLS, secrets, logs, backups, and updates.
- **Stack traces point to the bundle.** Builds emit source maps, and Node runs with `--enable-source-maps`.
- **Workspace packages must be bundled** (`pack.deps.alwaysBundle`), because they export TypeScript sources.
- Node 24 gets only critical fixes during maintenance.

## Alternatives considered

- **Bun:** built-in TypeScript, faster installs and startup, built-in database clients. A second runtime next to the toolchain, with compatibility risk in libraries, for speed this workload doesn't need. Elysia was considered only together with Bun.
- **Node 26 (active LTS):** newer, supported until April 2029. Nothing we need is 26-only yet.
- **No build step, with Node's type stripping:** one less step, but only erasable syntax, and Node refuses to strip types under `node_modules`, where workspace packages can end up in a container image.
- **Cloudflare Workers:** a good fit for Telegram webhooks and cron, but no persistent gateway connection, and the code would depend on platform-specific APIs.

## Not decided here

The HTTP and RPC framework, how the bots talk to the server (see ADR-003 and the adapter interface ADR), the database, and the deployment host, reverse proxy, and TLS.
