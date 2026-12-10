import { messageIdSchema } from "@tuntas/contracts";
import type { ConversationMessage } from "@tuntas/contracts";
import { describe, expect, it } from "vite-plus/test";

import { lastEscalationId } from "../src/features/conversations/utils/last-escalation.ts";

const sentAt = "2026-12-09T10:00:00.000Z";

const ai = (
  messageId: string,
  decision: "reply" | "escalate"
): ConversationMessage => ({
  messageId: messageIdSchema.parse(messageId),
  author: "ai",
  body: "Jawaban",
  sentAt,
  agentRun: { decision, sources: [] },
  rating: null,
});

const customer = (messageId: string): ConversationMessage => ({
  messageId: messageIdSchema.parse(messageId),
  author: "customer",
  body: "Halo",
  sentAt,
});

describe(lastEscalationId, () => {
  it("finds the AI message that escalated last", () => {
    expect(
      lastEscalationId([
        ai("m1", "escalate"),
        customer("m2"),
        ai("m3", "escalate"),
        ai("m4", "reply"),
        customer("m5"),
      ])
    ).toBe("m3");
  });

  it("is null when the AI never escalated", () => {
    expect(lastEscalationId([customer("m1"), ai("m2", "reply")])).toBeNull();
  });
});
