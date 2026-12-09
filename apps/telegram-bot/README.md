# telegram-bot

The **Channel adapter** for Telegram, the first **Customer channel** ([ADR-006](../../docs/adr/0006-channel-adapter-interface.md), [ADR-009](../../docs/adr/0009-grammy-and-discord-js.md)). One process serves one **Channel connection**: one Business's Telegram bot.

- A Customer's private text message goes to `customerChannel.receiveMessage`. Other kinds of messages and a bare `/start` are ignored.
- `/start <token>`, from a Business's account-linking deep link, goes to `customerChannel.linkIdentity`, and the bot replies with the server's text ([ADR-024](../../docs/adr/0024-verify-customers-by-account-linking.md)). A token the server rejects gets no reply.
- `outbox.stream` delivers **Outbox commands**. The bot sends each `send_message` to the Customer's chat and acknowledges it with `outbox.ack`. An `ask_for_rating` is sent the same way, with buttons 1 to 5 under it.
- Pressing a rating button goes to `customerChannel.rateConversation` with the Conversation the button names. The bot replaces the prompt with the server's reply, which also removes the buttons. A button it doesn't know, or a score the server rejects, only stops the button's spinner.
- It receives updates by long polling, so it needs no public URL ([ADR-003](../../docs/adr/0003-one-app-per-process.md)).

## Environment

| Variable | What |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | The token BotFather gives the bot. |
| `CHANNEL_CONNECTION_KEY` | The Channel connection's key, sent as `Authorization: Bearer <key>`. In production, `compose.prod.yaml` fills it from `TELEGRAM_CHANNEL_CONNECTION_KEY`. |
| `SERVER_URL` | The server's base URL. Defaults to `http://localhost:3000`. |

Without the token or the key (missing or blank), the bot logs one warning and stays idle until it is stopped, so a deploy without them keeps running. A token that is present but malformed stops it at startup.

## Get a bot token

1. In Telegram, open [@BotFather](https://t.me/BotFather) and send `/newbot`.
2. Give the bot a name, then a username that ends in `bot`.
3. BotFather replies with the token, such as `123456789:AA…`. Keep it secret. `/revoke` replaces it.

Use one bot per environment. Telegram lets only one process poll a token, so a second copy fails with `409: Conflict`.

## Run it locally

1. Copy `.env.example` to `.env` in `apps/telegram-bot` (it is gitignored), and fill in the token and the Telegram connection key that `vp run db:keys` prints.
2. Run `vp run dev` from the repository root. The bot reloads when `.env` changes.
3. The bot prints `telegram-bot polling as @<username>`. Message it from your Telegram account to send a Customer message.

## How it fails

- **The server can't take a message:** the bot retries twice, then stops without confirming the update and exits. After a restart Telegram delivers the update again, and the server answers `duplicate` for a message it already stored.
- **The server rejects a message** (a 4xx other than 401): the bot logs it and moves on.
- **The server can't take a rating:** the same as a message: two retries, then the bot stops without confirming the update.
- **The server refuses the connection key** (`UNAUTHORIZED` for a wrong key, `FORBIDDEN` for an operator channel's key): this is a configuration problem, so the bot doesn't retry. It logs one `connection_key` event, stops polling without confirming the update, and stays idle until it restarts with the right key. Telegram then delivers the update again.
- **Sending a reply fails:** a rate limit longer than 5 seconds, a network error, or a Telegram 5xx is acknowledged as retryable. Anything else, such as a Customer who blocked the bot, is permanent.
- **The stream drops:** the bot reconnects after 1 second, doubling up to 30 seconds while the server stays unreachable.
- **`SIGTERM`:** the bot stops polling and closes the stream. A reply already being sent may finish and be acknowledged. The process exits within 8 seconds.

Each received message, delivery, and stream connection logs one wide event ([ADR-011](../../docs/adr/0011-evlog-wide-events.md)), without message text or names.
