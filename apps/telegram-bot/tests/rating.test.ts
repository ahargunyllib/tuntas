import { ORPCError } from "@orpc/server";
import type { Update } from "grammy/types";
import { describe, expect, it } from "vite-plus/test";

import type { ChannelServer } from "../src/channel-server.ts";
import { parseRatingButton } from "../src/rating.ts";
import {
  createTestBot,
  fakeServer,
  startFakeTelegram,
  wideEvents,
} from "./fakes.ts";

type RateConversationInput = Parameters<
  ChannelServer["customerChannel"]["rateConversation"]
>[0];

const CONVERSATION_ID = "cnv_8fK2mQ9xLp4RtW7vYb3Nz";

const press = (data: string): Update => ({
  update_id: 12,
  callback_query: {
    id: "cbq_1",
    from: { id: 5001, is_bot: false, first_name: "Ayu" },
    chat_instance: "instance-1",
    data,
    message: {
      message_id: 90,
      date: 1_800_000_000,
      chat: { id: 5001, type: "private", first_name: "Ayu" },
      text: "Seberapa membantu layanan kami tadi?",
    },
  },
});

describe(parseRatingButton, () => {
  it("reads the Conversation and the score from a rating button", () => {
    expect(parseRatingButton(`rate:${CONVERSATION_ID}:4`)).toStrictEqual({
      conversationId: CONVERSATION_ID,
      score: 4,
    });
  });

  it.each([
    `rate:${CONVERSATION_ID}:6`,
    `rate:${CONVERSATION_ID}:0`,
    `rate:${CONVERSATION_ID}`,
    `other:${CONVERSATION_ID}:4`,
    `rate:${CONVERSATION_ID}:4:extra`,
  ])("ignores %s", (data) => {
    expect(parseRatingButton(data)).toBeNull();
  });
});

describe("a Customer pressing a rating button", () => {
  it("sends the score to the server and replaces the prompt with the server's reply", async () => {
    await using telegram = await startFakeTelegram([]);
    const received: RateConversationInput[] = [];

    const bot = createTestBot(
      fakeServer({
        rateConversation: ({ input }) => {
          received.push(input);

          return { outcome: "rated", reply: "Terima kasih! Nilai Anda: 4." };
        },
      }),
      telegram.apiRoot
    );

    await bot.handleUpdate(press(`rate:${CONVERSATION_ID}:4`));

    expect(received).toStrictEqual([
      {
        chat: { externalId: "5001" },
        conversationId: CONVERSATION_ID,
        score: 4,
      },
    ]);
    expect(telegram.otherCalls).toStrictEqual([
      { method: "answerCallbackQuery", body: { callback_query_id: "cbq_1" } },
      {
        method: "editMessageText",
        body: {
          chat_id: 5001,
          message_id: 90,
          text: "Terima kasih! Nilai Anda: 4.",
        },
      },
    ]);
  });

  it("logs the outcome and score without the reply text", async () => {
    await using telegram = await startFakeTelegram([]);
    wideEvents.length = 0;

    const bot = createTestBot(
      fakeServer({
        rateConversation: () => ({
          outcome: "already_rated",
          reply: "Sudah kami catat.",
        }),
      }),
      telegram.apiRoot
    );

    await bot.handleUpdate(press(`rate:${CONVERSATION_ID}:2`));

    expect(wideEvents).toContainEqual(
      expect.objectContaining({
        operation: "rate_conversation",
        conversation: { id: CONVERSATION_ID },
        customerRating: { score: 2, outcome: "already_rated" },
      })
    );
    expect(JSON.stringify(wideEvents)).not.toContain("Sudah kami catat.");
  });

  it("only stops the spinner for a button it doesn't know", async () => {
    await using telegram = await startFakeTelegram([]);

    const bot = createTestBot(fakeServer({}), telegram.apiRoot);

    await bot.handleUpdate(press("something:else"));

    expect(telegram.otherCalls).toStrictEqual([
      { method: "answerCallbackQuery", body: { callback_query_id: "cbq_1" } },
    ]);
  });

  it("confirms the update and keeps the buttons when the server rejects the rating", async () => {
    await using telegram = await startFakeTelegram([]);

    const bot = createTestBot(
      fakeServer({
        rateConversation: () => {
          throw new ORPCError("BAD_REQUEST");
        },
      }),
      telegram.apiRoot
    );

    await expect(
      bot.handleUpdate(press(`rate:${CONVERSATION_ID}:4`))
    ).resolves.toBeUndefined();
    expect(telegram.otherCalls).toStrictEqual([
      { method: "answerCallbackQuery", body: { callback_query_id: "cbq_1" } },
    ]);
  });

  it("stops without confirming the update when the server can't take the rating", async () => {
    await using telegram = await startFakeTelegram([]);

    const bot = createTestBot(
      fakeServer({
        rateConversation: () => {
          throw new ORPCError("INTERNAL_SERVER_ERROR");
        },
      }),
      telegram.apiRoot
    );

    await expect(
      bot.handleUpdate(press(`rate:${CONVERSATION_ID}:4`))
    ).rejects.toThrow("ServerCallFailed");
    expect(telegram.otherCalls).toStrictEqual([]);
  });
});
