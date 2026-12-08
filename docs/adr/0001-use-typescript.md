# ADR-001: Use TypeScript for the whole stack

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Tuntas has several parts that will be built and maintained by one person:

- channel adapters for customers (Telegram first) and operators (Discord first)
- the AI agent loop: retrieval, tool calls, escalation
- background jobs, such as auto-resolving and auto-closing tickets
- a web app for business admins: knowledge, configuration, metrics

The project is also a portfolio piece, so every technical decision needs to be explainable and owned.

## Decision

Use TypeScript for every part of the system: backend, adapters, agent, jobs, and web app.

## Reasons

- **Familiarity.** TypeScript is the language I know best. Time goes into the product instead of the language.
- **One language end to end.** Types for tickets, conversations, and adapter messages can be shared between the backend and the web app.
- **AI ecosystem.** LLM provider SDKs and the official MCP SDK are available in TypeScript, and MCP support is in scope.
- **Channel libraries.** Telegram and Discord both have mature TypeScript libraries.

## Consequences

- TypeScript types disappear at runtime. Data from outside (channel webhooks, LLM tool-call arguments, business tool responses) must be validated at the boundary with a runtime schema library.
- The runtime is single-threaded per process. CPU-heavy work, such as parsing large documents, should run in background jobs or workers, not in the request path.
- `strict` mode is on from the start. Turning it on later is much harder.

## Alternatives considered

- **Go:** strong for long-running services such as bots and workers, but its AI and agent tooling is thinner, and the web app would still be in TypeScript, so there would be two languages.
- **Python:** the richest ML and AI ecosystem, but I'm less familiar with it, and it would also mean two languages.

## Not decided here

These are separate decisions, each with its own ADR when it comes up: the runtime, the backend framework, repository and monorepo layout, the database, and the LLM provider.
