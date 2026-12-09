import { messageIdSchema } from "@tuntas/contracts";
import type { ConversationMessage } from "@tuntas/contracts";
import { describe, expect, it } from "vite-plus/test";

import { questionBefore } from "../src/features/conversations/utils/question-before.ts";

const sentAt = "2026-12-09T10:00:00.000Z";

const customer = (messageId: string, body: string): ConversationMessage => ({
  messageId: messageIdSchema.parse(messageId),
  author: "customer",
  body,
  sentAt,
});

const ai = (messageId: string): ConversationMessage => ({
  messageId: messageIdSchema.parse(messageId),
  author: "ai",
  body: "Jawaban",
  sentAt,
  agentRun: { decision: "reply", sources: [] },
  rating: null,
});

const system = (messageId: string): ConversationMessage => ({
  messageId: messageIdSchema.parse(messageId),
  author: "system",
  body: "Sebentar ya",
  sentAt,
});

describe(questionBefore, () => {
  it("joins the Customer's messages since the previous answer", () => {
    const messages = [
      customer("m1", "Halo"),
      ai("m2"),
      customer("m3", "Berapa ongkir"),
      system("m4"),
      customer("m5", "ke Bandung?"),
      ai("m6"),
    ];

    expect([
      questionBefore(messages, "m2"),
      questionBefore(messages, "m6"),
    ]).toStrictEqual(["Halo", "Berapa ongkir ke Bandung?"]);
  });

  it("is empty when no Customer message came before the reply", () => {
    expect(questionBefore([ai("m1")], "m1")).toBe("");
  });
});
