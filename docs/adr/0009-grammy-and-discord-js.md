# ADR-009: grammY and discord.js for the bots

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Each bot is one long-running process for one platform, a thin client of the server, with no state that must survive a restart (ADR-003, ADR-006).
- The cross-platform abstraction is the oRPC contract (ADR-006). A bot only translates between its platform and that contract.
- The Telegram bot receives customer messages and sends replies.
- The Discord bot creates a thread per ticket with a summary and a Claim button, reads operator messages in those threads, and answers a button press within 3 seconds.
- Bots must not need a public URL (ADR-003).

## Decision

- **Telegram: grammY 1**, with long polling and the `auto-retry` plugin for rate limits.
- **Discord: discord.js 14**, connected to the gateway.
  - Intents are limited to guilds, guild messages, and message content.
  - Message content is a privileged intent, enabled for the bot in the Discord developer portal.
- Each library stays inside its bot app. The server never imports either.

## Reasons

- **grammY** is written in TypeScript, maintained (1.48 in November 2026), and polls without a public URL. `auto-retry` covers Telegram's 429 responses, the retryable failures of ADR-006.
- **discord.js** is the most complete Discord library: gateway, threads, buttons, and interactions, with the most documentation and examples.
- **The gateway is required.** Operator messages in threads only arrive through it. HTTP interactions alone cover button presses, not messages.
- **The point of this project is the AI and the support flow**, not platform internals, so the higher-level libraries win.

## Consequences

- **discord.js caches guilds, channels, and members in memory.** The cache can be lost on restart, so the bots stay stateless, but the process uses more memory.
- **Long polling allows one running copy per Telegram bot token**, which matches one process per connection (ADR-006).
- **discord.js 15 is in development.** Moving to it is a later upgrade inside one app.

## Alternatives considered

- **Telegraf:** no release since February 2024.
- **node-telegram-bot-api:** a thin wrapper with weaker types.
- **`@discordjs/core`:** no cache, which fits a stateless bot best, but it exposes the raw API, so more Discord code is written by hand.
- **Vercel Chat SDK** (`chat`, with Telegram and Discord adapters): one API for all platforms, but it duplicates the contract's job and keeps its own state:
  - The contract already makes the server channel-agnostic, and each bot serves one platform, so the cross-platform layer would go unused.
  - It stores thread subscriptions, locks, and a cache in a state adapter: memory, which loses them on restart, or Redis, one more service. In Tuntas the server owns that state.
  - It fits a different architecture: one process serving every platform, with no bot apps.
- **Telegram webhooks:** need a public HTTPS URL.

## Not decided here

Message formatting on each platform, slash commands, and the bot's Discord permissions beyond reading and writing in the queue channel.
