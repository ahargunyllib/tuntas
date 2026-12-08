import { ORPCError } from "@orpc/server";
import type { Update } from "grammy/types";
import { describe, expect, it } from "vite-plus/test";

import { createBot } from "../src/bot.ts";
import type { ChannelServer } from "../src/channel-server.ts";
import { createTestBot, fakeServer } from "./fakes.ts";

type ReceiveMessageInput = Parameters<
  ChannelServer["customerChannel"]["receiveMessage"]
>[0];

const customerUpdate = (updateId: number, text: string): Update => ({
  update_id: updateId,
  message: {
    message_id: 77,
    date: 1_800_000_000,
    chat: {
      id: 5001,
      type: "private",
      first_name: "Ayu",
      last_name: "Lestari",
    },
    from: { id: 5001, is_bot: false, first_name: "Ayu", last_name: "Lestari" },
    text,
  },
});

const startCommand: Update = {
  update_id: 1,
  message: {
    message_id: 76,
    date: 1_800_000_000,
    chat: { id: 5001, type: "private", first_name: "Ayu" },
    from: { id: 5001, is_bot: false, first_name: "Ayu" },
    text: "/start",
    entities: [{ type: "bot_command", offset: 0, length: "/start".length }],
  },
};

describe(createBot, () => {
  it("passes a Customer's Telegram message to the server", async () => {
    const received: ReceiveMessageInput[] = [];

    const bot = createTestBot(
      fakeServer({
        receiveMessage: ({ input }) => {
          received.push(input);

          return { status: "accepted" };
        },
      })
    );

    await bot.handleUpdate(customerUpdate(1, "Where is my order?"));

    expect(received).toStrictEqual([
      {
        chat: { externalId: "5001" },
        sender: { externalId: "5001", displayName: "Ayu Lestari" },
        message: {
          externalId: "5001:77",
          text: "Where is my order?",
          sentAt: "2027-01-15T08:00:00.000Z",
        },
      },
    ]);
  });

  it("keys a repeated update by the same message, so the server can call it a duplicate", async () => {
    const externalIds: string[] = [];

    const bot = createTestBot(
      fakeServer({
        receiveMessage: ({ input }) => {
          const status = externalIds.includes(input.message.externalId)
            ? "duplicate"
            : "accepted";

          externalIds.push(input.message.externalId);

          return { status };
        },
      })
    );

    await bot.handleUpdate(customerUpdate(1, "Where is my order?"));
    await bot.handleUpdate(customerUpdate(1, "Where is my order?"));

    expect(externalIds).toStrictEqual(["5001:77", "5001:77"]);
  });

  it("doesn't pass /start to the server", async () => {
    const bot = createTestBot(fakeServer({}));

    await expect(bot.handleUpdate(startCommand)).resolves.toBeUndefined();
  });

  it("retries while the server is unavailable", async () => {
    let calls = 0;

    const bot = createTestBot(
      fakeServer({
        receiveMessage: () => {
          calls += 1;

          if (calls === 1) {
            throw new ORPCError("SERVICE_UNAVAILABLE");
          }

          return { status: "accepted" };
        },
      })
    );

    await bot.handleUpdate(customerUpdate(1, "Hello"));

    expect(calls).toBe(2);
  });

  it("fails the update when the server stays unavailable, so Telegram delivers it again", async () => {
    let calls = 0;

    const bot = createTestBot(
      fakeServer({
        receiveMessage: () => {
          calls += 1;
          throw new ORPCError("NOT_IMPLEMENTED");
        },
      })
    );

    await expect(bot.handleUpdate(customerUpdate(1, "Hello"))).rejects.toThrow(
      "ServerCallFailed"
    );
    expect(calls).toBe(3);
  });

  it("skips a message the server rejects, without retrying", async () => {
    let calls = 0;

    const bot = createTestBot(
      fakeServer({
        receiveMessage: () => {
          calls += 1;
          throw new ORPCError("BAD_REQUEST");
        },
      })
    );

    await expect(
      bot.handleUpdate(customerUpdate(1, "Hello"))
    ).resolves.toBeUndefined();
    expect(calls).toBe(1);
  });

  it("stops on a refused connection key without retrying or confirming the update", async () => {
    let calls = 0;

    const bot = createTestBot(
      fakeServer({
        receiveMessage: ({ errors }) => {
          calls += 1;
          throw errors.UNAUTHORIZED();
        },
      })
    );

    await expect(bot.handleUpdate(customerUpdate(1, "Hello"))).rejects.toThrow(
      "ConnectionKeyRefused"
    );
    expect(calls).toBe(1);
  });
});
