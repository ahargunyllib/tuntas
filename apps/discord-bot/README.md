# discord-bot

The **Operator channel** adapter for Discord ([ADR-006](../../docs/adr/0006-channel-adapter-interface.md), [ADR-009](../../docs/adr/0009-grammy-and-discord-js.md)). One process serves one **Channel connection**: one Business, one Discord queue channel.

## What it does

- **Opens a thread per Ticket.** For each `open_ticket` command, it posts a ticket card in the queue channel and starts a thread on it. The card has a status line, the **Handoff summary**, the Customer's previous Ticket number when there is one, the proposed action of an **Approval**, and a Claim button. The bot acks the command with the thread ID.
- **Keeps the card current.** For `update_ticket`, it rewrites the card's status line and owner, with the buttons that status allows. A Ticket in the Queue also gets an urgency menu and an "Assign to…" menu of the server's members:

  | Status | Buttons |
  | --- | --- |
  | Open, no Owner | Claim, urgency menu, assign menu |
  | In progress, action awaiting approval | Approve, Reject, Release, Wait on customer, Resolve, urgency menu, assign menu |
  | In progress | Release, Wait on customer, Resolve, urgency menu, assign menu |
  | Waiting on customer, Resolved, Closed | none |

- **Shows an urgency change.** For `change_ticket_urgency`, it recolors the Handoff summary, sets its Urgency field, and replaces the AI's reason with "Set by Ayu".

- **Posts Customer and system messages** in the thread for `post_to_ticket`.
- **Reminds Operators about unclaimed Tickets.** For `remind_unclaimed_ticket`, it posts in the queue channel itself, not the thread, so every Operator sees it: "**TCK-1042** has waited 30 minutes without an owner", with a link to the thread and no mentions.
- **Answers a Claim press.** It acknowledges the press at once, so it meets Discord's 3-second limit, and then replies only to the Operator who pressed it: "TCK-1042 is yours.", "TCK-1042 is already claimed by Ayu.", or, for a Ticket that can't be claimed, "TCK-1042 is Closed, so it can't be claimed."
- **Answers a Release, Wait on customer, or Resolve press** the same way, through `operatorChannel.moveTicket`: "TCK-1042 is now Resolved.", "TCK-1042 is back in the queue for anyone to claim.", "TCK-1042 belongs to Rina. Only its owner can change it.", or, when the Ticket already left In progress, "TCK-1042 is Resolved, so nothing changed."
- **Answers an urgency pick** from any Operator, through `operatorChannel.setTicketUrgency`: "TCK-1042 is now High urgency.", "TCK-1042 is already High urgency.", or, for a Ticket outside the Queue, "TCK-1042 is Resolved, so its urgency can't change."
- **Answers an assign pick** through `operatorChannel.assignTicket`. Any Operator assigns an Open Ticket; only the Owner assigns an In progress one. Picking a bot changes nothing. "TCK-1042 now belongs to Budi.", "TCK-1042 already belongs to Budi.", "TCK-1042 belongs to Rina. Only its owner can hand it to someone else.", or "TCK-1042 is Closed, so it can't be assigned."
- **Answers an Approve or Reject press** through `operatorChannel.decideApproval`, with up to 20 seconds for the approved call: "Approved. refund_order ran for TCK-1042. Tell the customer the result.", "Rejected. refund_order wasn't called for TCK-1042. Tell the customer.", "TCK-1042 belongs to Rina. Only its owner approves or rejects its action.", or "Rina already approved the action on TCK-1042."
- **Sends Operator messages to the server.** Each message in a ticket thread goes to `operatorChannel.postMessage`. The server decides who sees it, and the bot reacts to the message:

  | Reaction | Meaning                                            |
  | -------- | -------------------------------------------------- |
  | 📨       | The **Owner**'s message was sent to the Customer.  |
  | 📝       | An internal note, seen only by Operators.          |
  | ⚠️       | The server didn't take the message. Send it again. |

The bot keeps no state ([ADR-003](../../docs/adr/0003-one-app-per-process.md)). A thread's ID is the ID of the card it starts from, so the bot finds the card to update from the thread ID alone.

Commands arrive one at a time through `outbox.stream`, and the bot acks each one before it gets the next. If the stream fails, the bot reconnects after 1 s, doubling the wait up to 30 s. A failed Discord call is acked as a failure. It is retryable for rate limits, server errors, and network errors, and not retryable when Discord refuses the request, such as a missing permission or a deleted thread.

If the server refuses the connection key (`UNAUTHORIZED` for a wrong key, `FORBIDDEN` for a customer channel's key), that is a configuration problem, not an outage. The bot logs it once in `outbox_stream` and stops reading the outbox until it restarts with the right key. A button press or a thread message answered this way tells the Operator to have the bot's settings checked.

## Create the Discord app

1. In the [Discord developer portal](https://discord.com/developers/applications), select **New Application**.
2. On the **Bot** page:
   - Select **Reset Token** and keep the token. It is `DISCORD_BOT_TOKEN`.
   - Under **Privileged Gateway Intents**, turn on **Message Content Intent**. Without it, Operator messages arrive empty.
3. On the **OAuth2** page, open the **URL Generator**:
   - Scopes: `bot`.
   - Bot permissions: **View Channels**, **Send Messages**, **Embed Links**, **Read Message History**, **Add Reactions**, **Create Public Threads**, and **Send Messages in Threads**. The permissions integer is `309237730368`.
4. Open the generated URL and add the bot to your Discord server.
5. Create a text channel for the queue, for example `#support-queue`. Give the bot the permissions above in that channel if the server's roles don't already.
6. In Discord, turn on **Settings → Advanced → Developer Mode**. Right-click the queue channel and select **Copy Channel ID**. It is `DISCORD_QUEUE_CHANNEL_ID`.

The bot uses three gateway intents: **Guilds**, **Guild Messages**, and **Message Content** (privileged).

## Environment

| Variable | What |
| --- | --- |
| `DISCORD_BOT_TOKEN` | The bot token from the developer portal. |
| `DISCORD_QUEUE_CHANNEL_ID` | The ID of the queue channel, where ticket cards and threads go. |
| `CHANNEL_CONNECTION_KEY` | The key of this bot's Channel connection. The bot sends it as `Authorization: Bearer <key>`, and the server finds the Business from it. |
| `SERVER_URL` | The Tuntas server. Defaults to `http://localhost:3000`. |

The first three are needed to connect. If any of them is missing or empty, the bot logs one `startup` warning that names them and stays idle until it is stopped, then exits 0. Production and `vp run dev` keep running before the Discord app exists. A value that is present but invalid, such as a queue channel ID that isn't a Discord ID, stops the bot at startup.

In production, `compose.prod.yaml` passes the three from the host's shared `.env`, empty when unset. The key comes from `DISCORD_CHANNEL_CONNECTION_KEY` there, because the Telegram bot's key shares that file.

## Run it locally

```bash
cp apps/discord-bot/.env.example apps/discord-bot/.env   # then fill in the values
vp run dev                                               # every app, the bot included
```

`vp run dev` in `apps/discord-bot` runs only the bot. It loads `.env` from the app folder when the file exists. Without it, the bot stays idle.

Stop the bot with `Ctrl+C` or `SIGTERM`. It stops reading the outbox, finishes the command and the Operator actions in progress, then disconnects from Discord. It exits after 8 s whatever happens.

## Logs

The bot writes one wide event per unit of work with evlog ([ADR-011](../../docs/adr/0011-evlog-wide-events.md)):

| `operation` | When |
| --- | --- |
| `outbox_stream` | Each connection to the outbox stream, with the number of commands handled |
| `outbox_delivery` | Each command, with its ID, kind, and outcome |
| `ticket_claim` | Each Claim press, with the thread ID, the Operator's Discord ID, and `press.outcome` |
| `ticket_release`, `ticket_wait_on_customer`, `ticket_resolve` | Each press of that button, with the same fields as `ticket_claim` |
| `ticket_assign` | Each assign pick, with the same fields as `ticket_claim` |
| `ticket_urgency` | Each urgency pick, with the same fields as `ticket_claim` |
| `approval_approve`, `approval_reject` | Each Approve or Reject press, with the same fields as `ticket_claim` |
| `thread_message` | Each Operator message in a ticket thread, with its IDs and where it went |
| `startup` | Only when Discord isn't configured, with the missing variables |
| `shutdown` | Shutdown, with the signal |

Events carry IDs and outcomes only, never message text or names.

## Tests

```bash
vp test apps/discord-bot
```

The tests replace Discord with a fake queue channel and the server with an in-memory oRPC router that implements the contract. Nothing calls Discord.
