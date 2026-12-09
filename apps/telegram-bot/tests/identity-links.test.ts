import { ORPCError } from "@orpc/server";
import type { Update } from "grammy/types";
import { describe, expect, it } from "vite-plus/test";

import type { ChannelServer } from "../src/channel-server.ts";
import { createTestBot, fakeServer, startFakeTelegram } from "./fakes.ts";

type LinkIdentityInput = Parameters<
  ChannelServer["customerChannel"]["linkIdentity"]
>[0];

const startWith = (payload: string): Update => {
  const text = payload === "" ? "/start" : `/start ${payload}`;

  return {
    update_id: 9,
    message: {
      message_id: 80,
      date: 1_800_000_000,
      chat: { id: 5001, type: "private", first_name: "Ayu" },
      from: { id: 5001, is_bot: false, first_name: "Ayu" },
      text,
      entities: [{ type: "bot_command", offset: 0, length: "/start".length }],
    },
  };
};

describe("linking a Customer's identity from a Telegram deep link", () => {
  it("sends the link token to the server and replies with the server's text", async () => {
    await using telegram = await startFakeTelegram([
      { ok: true, messageId: 81 },
    ]);

    const received: LinkIdentityInput[] = [];

    const bot = createTestBot(
      fakeServer({
        linkIdentity: ({ input }) => {
          received.push(input);

          return { outcome: "linked", reply: "Akun Anda sudah terhubung." };
        },
      }),
      telegram.apiRoot
    );

    await bot.handleUpdate(startWith("tok_AbC-123"));

    expect(received).toStrictEqual([
      {
        chat: { externalId: "5001" },
        sender: { externalId: "5001", displayName: "Ayu" },
        token: "tok_AbC-123",
      },
    ]);
    expect(telegram.sent).toStrictEqual([
      { chat_id: 5001, text: "Akun Anda sudah terhubung." },
    ]);
  });

  it("ignores a bare /start", async () => {
    const bot = createTestBot(fakeServer({}));

    await expect(bot.handleUpdate(startWith(""))).resolves.toBeUndefined();
  });

  it("confirms the update without a reply when the server rejects the token", async () => {
    await using telegram = await startFakeTelegram([]);

    const bot = createTestBot(
      fakeServer({
        linkIdentity: () => {
          throw new ORPCError("BAD_REQUEST");
        },
      }),
      telegram.apiRoot
    );

    await expect(
      bot.handleUpdate(startWith("tok_AbC-123"))
    ).resolves.toBeUndefined();
    expect(telegram.sent).toStrictEqual([]);
  });
});
