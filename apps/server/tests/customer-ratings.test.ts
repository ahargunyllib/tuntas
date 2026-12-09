import { conversationsTable, eventsTable, ticketsTable } from "@tuntas/db";
import type { CONVERSATION_OUTCOMES, ConversationId } from "@tuntas/db";
import { and, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { closeConversation } from "../src/modules/conversations/service.ts";
import { createHarness, createTicket } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, clientFor, close } = createHarness();

const ratingEventsOf = async (conversationId: ConversationId) =>
  await db
    .select({ data: eventsTable.data })
    .from(eventsTable)
    .where(
      and(
        eq(eventsTable.subjectId, conversationId),
        eq(eventsTable.type, "conversation.rated")
      )
    );

const setUpConversation = async () => {
  const { business, telegram } = await createBusinessWithConnections(
    db,
    "Toko Contoh"
  );

  const { ticket, conversation, chatId } = await createTicket(db, business.id);
  await db.delete(ticketsTable).where(eq(ticketsTable.id, ticket.id));

  const closeAs = async (outcome: (typeof CONVERSATION_OUTCOMES)[number]) => {
    await db.transaction(async (tx) => {
      await closeConversation(tx, conversation.id, outcome, "idle_time");
    });
  };

  const rate = async (score: number, chat = chatId) =>
    await clientFor(telegram.key).customerChannel.rateConversation({
      chat: { externalId: chat },
      conversationId: conversation.id,
      score,
    });

  return { business, telegram, conversation, chatId, closeAs, rate };
};

describe("a Customer rating the support", () => {
  afterAll(async () => {
    await close();
  });

  it("stores the first score as an Event, and keeps it when the Customer presses again", async () => {
    const { conversation, closeAs, rate } = await setUpConversation();
    await closeAs("ai_answered");

    await expect(rate(4)).resolves.toStrictEqual({
      outcome: "rated",
      reply: "Terima kasih! Nilai Anda: 4 dari 5.",
    });
    await expect(rate(2)).resolves.toMatchObject({ outcome: "already_rated" });
    await expect(ratingEventsOf(conversation.id)).resolves.toStrictEqual([
      { data: { score: 4 } },
    ]);
  });

  it("counts a late score for the old Conversation after a new one started", async () => {
    const { business, telegram, conversation, chatId, closeAs, rate } =
      await setUpConversation();

    await closeAs("escalated");

    await clientFor(telegram.key).customerChannel.receiveMessage({
      chat: { externalId: chatId },
      sender: { externalId: "rina", displayName: "Rina" },
      message: {
        externalId: "late-1",
        text: "Satu lagi, ya.",
        sentAt: new Date().toISOString(),
      },
    });

    await expect(rate(5)).resolves.toMatchObject({ outcome: "rated" });
    await expect(ratingEventsOf(conversation.id)).resolves.toStrictEqual([
      { data: { score: 5 } },
    ]);
    await expect(
      db
        .select({ status: conversationsTable.status })
        .from(conversationsTable)
        .where(eq(conversationsTable.businessId, business.id))
    ).resolves.toContainEqual({ status: "open" });
  });

  it("refuses a score for an open Conversation, another chat's Conversation, or an abandoned one", async () => {
    const open = await setUpConversation();
    const closed = await setUpConversation();
    const abandoned = await setUpConversation();
    await closed.closeAs("ai_answered");
    await abandoned.closeAs("abandoned");

    await expect(open.rate(4)).resolves.toStrictEqual({
      outcome: "not_rateable",
      reply: "Maaf, nilai ini tidak bisa kami catat.",
    });
    await expect(closed.rate(4, "another-chat")).resolves.toMatchObject({
      outcome: "not_rateable",
    });
    await expect(abandoned.rate(4)).resolves.toMatchObject({
      outcome: "not_rateable",
    });
    await expect(ratingEventsOf(closed.conversation.id)).resolves.toStrictEqual(
      []
    );
  });

  it("refuses a score outside 1 to 5", async () => {
    const { closeAs, rate } = await setUpConversation();
    await closeAs("ai_answered");

    await expect(rate(6)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
