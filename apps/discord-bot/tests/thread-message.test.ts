import { Result } from "better-result";
import { initLogger } from "evlog";
import type { WideEvent } from "evlog";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import {
  forwardThreadMessage,
  INTERNAL_NOTE_REACTION,
  NOT_DELIVERED_REACTION,
  SENT_TO_CUSTOMER_REACTION,
} from "../src/thread-message.ts";
import type { ThreadMessage } from "../src/thread-message.ts";
import { createFakeServer } from "./fake-server.ts";
import type { FakeServerOptions } from "./fake-server.ts";
import { operator } from "./fixtures.ts";

const events: WideEvent[] = [];

initLogger({
  silent: true,
  drain: ({ event }) => {
    events.push(event);
  },
});

const THREAD_ID = "1300000000000000000";
const TEXT = "Hi Budi, the refund is on its way.";

const message = {
  externalId: "1300000000000000123",
  text: TEXT,
  sentAt: "2026-12-08T10:00:00.000Z",
};

const sendInThread = async (postMessage?: FakeServerOptions["postMessage"]) => {
  const server = createFakeServer({ postMessage });
  const reactions: string[] = [];

  const threadMessage: ThreadMessage = {
    threadId: THREAD_ID,
    operator,
    message,
    react: async (emoji) => {
      await Promise.resolve();
      reactions.push(emoji);

      return Result.ok();
    },
  };

  await forwardThreadMessage(threadMessage, {
    server: server.client,
    timeoutMs: 200,
  });

  return { server, reactions };
};

describe(forwardThreadMessage, () => {
  beforeEach(() => {
    events.length = 0;
  });

  it("sends the Operator's thread message to the server and marks it sent to the Customer", async () => {
    const { server, reactions } = await sendInThread(() => ({
      visibility: "sent_to_customer" as const,
    }));

    expect(server.posts).toStrictEqual([
      { threadId: THREAD_ID, operator, message },
    ]);
    expect(reactions).toStrictEqual([SENT_TO_CUSTOMER_REACTION]);
  });

  it("marks another Operator's message as an internal note", async () => {
    const { reactions } = await sendInThread(() => ({
      visibility: "internal_note" as const,
    }));

    expect(reactions).toStrictEqual([INTERNAL_NOTE_REACTION]);
  });

  it("leaves messages in threads that aren't tickets alone", async () => {
    const { reactions } = await sendInThread(({ errors }) => {
      throw errors.TICKET_NOT_FOUND();
    });

    expect(reactions).toStrictEqual([]);
  });

  it("warns the Operator when the server can't take the message", async () => {
    const { reactions } = await sendInThread();

    expect(reactions).toStrictEqual([NOT_DELIVERED_REACTION]);
  });

  it("warns the Operator when the server refuses the bot's key", async () => {
    const { reactions } = await sendInThread(({ errors }) => {
      throw errors.FORBIDDEN();
    });

    expect(reactions).toStrictEqual([NOT_DELIVERED_REACTION]);
  });

  it("logs the thread and message IDs but never the message text or names", async () => {
    await sendInThread(() => ({ visibility: "sent_to_customer" as const }));

    const logged = JSON.stringify(events);
    expect(logged).toContain(message.externalId);
    expect(logged).not.toContain(TEXT);
    expect(logged).not.toContain(operator.displayName);
  });
});
