# ADR-006: The channel adapter interface

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Bots are clients of the server and keep no state (ADR-003). They send channel events in, and receive outgoing commands through a stream they open, as oRPC event iterators over HTTP (ADR-004).
- Outgoing commands are stored before they are sent, and incoming events are idempotent (ADR-003).
- The customer and operator sides must stay channel-agnostic (docs/product.md). Telegram and Discord are only the first adapters.
- Every record belongs to a business, and the simulated businesses each need their own Telegram bot and Discord server.
- Discord expects a button press to be answered within 3 seconds.
- Telegram's `sendMessage` has no idempotency key.

## Decision

- **The contract is grouped by role, not by platform:**

  ```ts
  customerChannel.receiveMessage({ chat, sender, message: { externalId, text, sentAt } })
    → { status: "accepted" | "duplicate" }
  operatorChannel.claimTicket({ threadId, operator })
    → { ticketNumber } | TICKET_ALREADY_CLAIMED
  operatorChannel.postMessage({ threadId, operator, message })
    → { visibility: "sent_to_customer" | "internal_note" }
  outbox.stream() → event iterator of commands
  outbox.ack({ commandId, outcome: { ok: true, externalId? } | { ok: false, retryable, error } })
  ```

- **Commands say what to do, and the bot decides how it looks.**

  | Command | Bot does | `externalId` in the ack |
  | --- | --- | --- |
  | `send_message` | sends text to a customer chat | the channel's message ID |
  | `open_ticket` | creates the ticket thread with its summary, the Customer's previous Ticket, and a Claim button | the thread ID |
  | `post_to_ticket` | posts a customer or system message in the thread | — |
  | `update_ticket` | shows the new status and owner, with the buttons that status allows | — |

- **Return values answer the person who acted.** For example, "TCK-1042 is yours" or "already claimed by Ayu" after a Claim press. Changes everyone sees go through the outbox, so the thread's status line updates the same way for every cause.
- **`receiveMessage` returns at once.** The AI's answer arrives later as `send_message`.
- **One command in flight per connection, in order.**
  - The server sends the next command only after the previous one is acknowledged.
  - On reconnect, every pending command is sent again.
  - References such as the thread ID are filled in when a command is sent, not when it is created. A customer reply that arrives before its ticket thread exists therefore waits behind `open_ticket`.
  - Text longer than the channel takes (Telegram: 4,096 characters; a Discord thread post: 4,096) is split when the command is created: one command per part, at a paragraph, line, or word break, in order. Each part is retried on its own, so a failed part never sends an earlier part twice.
- **Failures:**
  - A `retryable` failure (rate limit, network) returns the command to pending with a backoff, up to 5 attempts.
  - After that, or for a failure that isn't retryable (the customer blocked the bot), the command is marked failed and an event is logged.
- **One bot process per connection.**
  - A connection is one business on one channel, stored in `channel_connections` with the hash of a random key.
  - The bot sends the key as `Authorization: Bearer <key>`, and the server derives the business and the channel from it.
  - Payloads carry no `businessId`, and a stream only carries its connection's commands.
  - Platform tokens and settings, such as the Discord queue channel ID, stay in the bot's environment.

## Reasons

- **Roles, not platforms.** A web chat widget would implement `customerChannel` with no server change, which is what "channel-agnostic" promises.
- **The server never knows about embeds, buttons, or MarkdownV2.** Platform formatting changes stay inside one bot.
- **Splitting return values from the outbox** fits Discord's 3-second rule, and keeps one path for what everyone sees.
- **Strict order is simple and enough at this scale.** It removes the race between a new ticket thread and the customer's next message without extra state in the bot.
- **The key carries the identity**, so a bot can't act for another business by changing a field.
- **One process per connection** keeps each bot a thin client with its configuration in the environment. Three simulated businesses means six containers from two images.

## Consequences

- **Delivery is at least once.** If a bot crashes after sending but before acknowledging, the customer can get the same message twice.
- **One slow send delays the others** on the same connection. At a few hundred milliseconds per send this is fine. Ordering per conversation is the fix if it isn't.
- **`channel_connections` is a new table**, and the first slice seeds one connection per channel with a key.
- **Adding a business means starting more containers.**
- **The server keeps track of the command in flight** for each open stream. This works at one replica (ADR-003).

## Alternatives considered

- **Procedures per platform** (`telegram.*`, `discord.*`): matches each API closely, but every new channel changes the server.
- **The server sends rendered messages** (Discord embeds, Telegram markup): the bots get thinner, but the server learns every platform.
- **Polling `outbox.pull` every second:** easier to debug, but up to a second of delay, and both bots call the server even when there is nothing to do.
- **Parallel delivery with references filled in at creation:** faster, but a customer reply can arrive before its thread exists, which needs a wait-and-retry rule.
- **One multi-tenant process per platform:** closer to a real SaaS, with tokens managed in the console, but the bot has to load its configuration from the server. Moving there later adds a connection ID to the contract.

## Not decided here

The bot libraries, Telegram polling or webhook, message text formatting, the other operator actions (release, resolve, assign, approve), and what happens when the server stops in the middle of an AI answer.
