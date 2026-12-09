import { once } from "node:events";

import { ORPCError } from "@orpc/server";
import type { OutboxCommand } from "@tuntas/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { ChannelServer } from "../src/channel-server.ts";
import { deliverOutbox } from "../src/outbox.ts";
import {
  createTestBot,
  fakeServer,
  startFakeTelegram,
  wideEvents,
} from "./fakes.ts";
import type { TelegramReply } from "./fakes.ts";

type Ack = Parameters<ChannelServer["outbox"]["ack"]>[0];

const reconnectDelay = { initialMs: 1, maxMs: 5 };

const sendMessage = (
  commandId: string,
  text = "Your order ships today."
): OutboxCommand => ({
  commandId,
  kind: "send_message",
  chatId: "5001",
  text,
});

const deliverAndStop = async (
  commands: OutboxCommand[],
  replies: TelegramReply[]
) => {
  await using telegram = await startFakeTelegram(replies);
  const shutdown = new AbortController();
  const acks: Ack[] = [];
  let connections = 0;

  const server = fakeServer({
    async *stream() {
      connections += 1;

      if (connections > 1) {
        shutdown.abort();

        return;
      }

      yield* commands;
    },
    ack: ({ input }) => {
      acks.push(input);

      return {};
    },
  });

  await deliverOutbox({
    server,
    api: createTestBot(server, telegram.apiRoot).api,
    shutdown: shutdown.signal,
    reconnectDelay,
  });

  return { acks, sent: telegram.sent };
};

describe(deliverOutbox, () => {
  it("sends a reply to the Customer's chat and acknowledges it with the Telegram message", async () => {
    const { acks, sent } = await deliverAndStop(
      [sendMessage("cmd_1")],
      [{ ok: true, messageId: 900 }]
    );

    expect(sent).toStrictEqual([
      { chat_id: "5001", text: "Your order ships today." },
    ]);
    expect(acks).toStrictEqual([
      { commandId: "cmd_1", outcome: { ok: true, externalId: "5001:900" } },
    ]);
  });

  it("asks for a rating with one button per score", async () => {
    const { acks, sent } = await deliverAndStop(
      [
        {
          commandId: "cmd_1",
          kind: "ask_for_rating",
          chatId: "5001",
          conversationId: "cnv_1",
          text: "Seberapa membantu layanan kami tadi?",
        },
      ],
      [{ ok: true, messageId: 900 }]
    );

    expect(sent).toStrictEqual([
      {
        chat_id: "5001",
        text: "Seberapa membantu layanan kami tadi?",
        reply_markup: {
          inline_keyboard: [
            [1, 2, 3, 4, 5].map((score) => ({
              text: String(score),
              callback_data: `rate:cnv_1:${score}`,
            })),
          ],
        },
      },
    ]);
    expect(acks).toStrictEqual([
      { commandId: "cmd_1", outcome: { ok: true, externalId: "5001:900" } },
    ]);
  });

  it("acknowledges each command before sending the next", async () => {
    const { acks, sent } = await deliverAndStop(
      [sendMessage("cmd_1", "First"), sendMessage("cmd_2", "Second")],
      [
        { ok: true, messageId: 900 },
        { ok: true, messageId: 901 },
      ]
    );

    expect(sent.map(({ text }) => text)).toStrictEqual(["First", "Second"]);
    expect(acks.map(({ commandId }) => commandId)).toStrictEqual([
      "cmd_1",
      "cmd_2",
    ]);
  });

  it("logs each delivery without the message text", async () => {
    wideEvents.length = 0;

    await deliverAndStop(
      [sendMessage("cmd_1")],
      [{ ok: true, messageId: 900 }]
    );

    expect(wideEvents).toContainEqual(
      expect.objectContaining({
        operation: "outbox_delivery",
        outboxCommand: { id: "cmd_1", kind: "send_message", outcome: "sent" },
      })
    );
    expect(JSON.stringify(wideEvents)).not.toContain("Your order ships today.");
  });

  it("acknowledges a long rate limit as a retryable failure", async () => {
    const { acks } = await deliverAndStop(
      [sendMessage("cmd_1")],
      [
        {
          ok: false,
          errorCode: 429,
          description: "Too Many Requests: retry after 60",
          retryAfter: 60,
        },
      ]
    );

    expect(acks).toMatchObject([
      { commandId: "cmd_1", outcome: { ok: false, retryable: true } },
    ]);
  });

  it("acknowledges a network failure as a retryable failure", async () => {
    const { acks } = await deliverAndStop(
      [sendMessage("cmd_1")],
      ["connection_reset"]
    );

    expect(acks).toMatchObject([
      { commandId: "cmd_1", outcome: { ok: false, retryable: true } },
    ]);
  });

  it("acknowledges a Customer who blocked the bot as a permanent failure", async () => {
    const { acks } = await deliverAndStop(
      [sendMessage("cmd_1")],
      [
        {
          ok: false,
          errorCode: 403,
          description: "Forbidden: bot was blocked by the user",
        },
      ]
    );

    expect(acks).toMatchObject([
      { commandId: "cmd_1", outcome: { ok: false, retryable: false } },
    ]);
    expect(JSON.stringify(acks)).toContain("bot was blocked by the user");
  });

  it("refuses an Operator channel command as a permanent failure", async () => {
    const { acks, sent } = await deliverAndStop(
      [
        {
          commandId: "cmd_1",
          kind: "update_ticket",
          threadId: "thread_1",
          ticketNumber: "TCK-1001",
          status: "in_progress",
          ownerName: "Budi",
          approvalPending: false,
        },
      ],
      []
    );

    expect(sent).toStrictEqual([]);
    expect(acks).toMatchObject([
      { commandId: "cmd_1", outcome: { ok: false, retryable: false } },
    ]);
  });

  it("reconnects after the stream fails", async () => {
    await using telegram = await startFakeTelegram([
      { ok: true, messageId: 900 },
    ]);

    const shutdown = new AbortController();
    const acks: Ack[] = [];
    let connections = 0;

    const server = fakeServer({
      async *stream() {
        connections += 1;

        if (connections === 1) {
          throw new ORPCError("NOT_IMPLEMENTED");
        }

        if (connections === 2) {
          yield sendMessage("cmd_1");
          throw new ORPCError("INTERNAL_SERVER_ERROR");
        }

        shutdown.abort();
      },
      ack: ({ input }) => {
        acks.push(input);

        return {};
      },
    });

    await deliverOutbox({
      server,
      api: createTestBot(server, telegram.apiRoot).api,
      shutdown: shutdown.signal,
      reconnectDelay,
    });

    expect(connections).toBe(3);
    expect(acks.map(({ commandId }) => commandId)).toStrictEqual(["cmd_1"]);
  });

  it("reconnects when an acknowledgement fails, so the server sends the command again", async () => {
    await using telegram = await startFakeTelegram([
      { ok: true, messageId: 900 },
      { ok: true, messageId: 901 },
      { ok: true, messageId: 902 },
    ]);

    const shutdown = new AbortController();
    const acked: string[] = [];
    let connections = 0;

    const server = fakeServer({
      async *stream() {
        connections += 1;

        if (connections > 2) {
          shutdown.abort();

          return;
        }

        yield sendMessage("cmd_1");
        yield sendMessage("cmd_2");
      },
      ack: ({ input }) => {
        if (connections === 1) {
          throw new ORPCError("COMMAND_NOT_IN_FLIGHT");
        }

        acked.push(input.commandId);

        return {};
      },
    });

    await deliverOutbox({
      server,
      api: createTestBot(server, telegram.apiRoot).api,
      shutdown: shutdown.signal,
      reconnectDelay,
    });

    expect(telegram.sent.map(({ text }) => text)).toHaveLength(3);
    expect(acked).toStrictEqual(["cmd_1", "cmd_2"]);
  });

  it("stops when shut down while waiting for a command", async () => {
    const shutdown = new AbortController();

    const server = fakeServer({
      async *stream({ signal }) {
        setTimeout(() => {
          shutdown.abort();
        }, 10);

        if (signal !== undefined) {
          await once(signal, "abort");
        }

        yield* [];
      },
    });

    await expect(
      deliverOutbox({
        server,
        api: createTestBot(server).api,
        shutdown: shutdown.signal,
        reconnectDelay,
      })
    ).resolves.toBe("stopped");
  });

  it("stops without reconnecting when the server refuses its connection key", async () => {
    let connections = 0;

    const server = fakeServer({
      stream: ({ errors }) => {
        connections += 1;
        throw errors.UNAUTHORIZED();
      },
    });

    await expect(
      deliverOutbox({
        server,
        api: createTestBot(server).api,
        shutdown: new AbortController().signal,
        reconnectDelay,
      })
    ).resolves.toBe("connection_refused");
    expect(connections).toBe(1);
  });
});
