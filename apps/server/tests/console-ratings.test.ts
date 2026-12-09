import {
  aiReplyRatingsTable,
  businessesTable,
  conversationsTable,
  customersTable,
  eventsTable,
  messagesTable,
} from "@tuntas/db";
import type { BusinessId, SelectMessage } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const createBusiness = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Toko Contoh" })
    .returning();

  return { business, client: await consoleClientFor(business.id) };
};

const createConversation = async (businessId: BusinessId) => {
  const [customer] = await db
    .insert(customersTable)
    .values({
      businessId,
      channel: "telegram",
      externalUserId: crypto.randomUUID(),
      displayName: "Rina",
    })
    .returning();

  const [conversation] = await db
    .insert(conversationsTable)
    .values({
      businessId,
      customerId: customer.id,
      channel: "telegram",
      externalChatId: crypto.randomUUID(),
    })
    .returning();

  const addMessage = async (author: SelectMessage["author"], body: string) => {
    const [message] = await db
      .insert(messagesTable)
      .values({
        businessId,
        conversationId: conversation.id,
        author,
        body,
      })
      .returning();

    return message;
  };

  return { conversation, addMessage };
};

const aiMessagesOf = async (
  client: Awaited<ReturnType<typeof createBusiness>>["client"],
  conversationId: SelectMessage["conversationId"]
) => {
  const { messages } = await client.console.conversations.get({
    conversationId,
  });

  return messages.flatMap((message) =>
    message.author === "ai" ? [message.rating] : []
  );
};

describe("rating AI replies", () => {
  afterAll(async () => {
    await close();
  });

  it("stores a rating with its correction, shows it on the reply, and records an Event", async () => {
    const { business, client } = await createBusiness();
    const { conversation, addMessage } = await createConversation(business.id);
    await addMessage("customer", "Berapa ongkir ke Bandung?");
    const reply = await addMessage("ai", "Ongkir ke Bandung Rp10.000.");

    const rated = await client.console.conversations.rateReply({
      messageId: reply.id,
      rating: "bad",
      correction: "  Ongkir ke Bandung Rp15.000.  ",
    });

    expect(rated).toMatchObject({
      rating: "bad",
      correction: "Ongkir ke Bandung Rp15.000.",
    });
    await expect(aiMessagesOf(client, conversation.id)).resolves.toStrictEqual([
      rated,
    ]);
    await expect(
      db
        .select({ type: eventsTable.type, data: eventsTable.data })
        .from(eventsTable)
        .where(eq(eventsTable.subjectId, reply.id))
    ).resolves.toMatchObject([
      {
        type: "ai_reply.rated",
        data: { rating: "bad", hasCorrection: true },
      },
    ]);
  });

  it("replaces an earlier rating and records each one as an Event", async () => {
    const { business, client } = await createBusiness();
    const { conversation, addMessage } = await createConversation(business.id);
    const reply = await addMessage("ai", "Pesanan dikirim besok.");

    await client.console.conversations.rateReply({
      messageId: reply.id,
      rating: "bad",
      correction: "Pesanan dikirim lusa.",
    });
    await client.console.conversations.rateReply({
      messageId: reply.id,
      rating: "good",
    });

    await expect(aiMessagesOf(client, conversation.id)).resolves.toMatchObject([
      { rating: "good", correction: null },
    ]);
    await expect(
      db
        .select()
        .from(aiReplyRatingsTable)
        .where(eq(aiReplyRatingsTable.messageId, reply.id))
    ).resolves.toHaveLength(1);
    await expect(
      db
        .select({ data: eventsTable.data })
        .from(eventsTable)
        .where(eq(eventsTable.subjectId, reply.id))
        .orderBy(eventsTable.occurredAt)
    ).resolves.toMatchObject([
      { data: { rating: "bad", hasCorrection: true } },
      { data: { rating: "good", hasCorrection: false } },
    ]);
  });

  it("rates only an AI reply of the signed-in Business", async () => {
    const { business, client } = await createBusiness();
    const { addMessage } = await createConversation(business.id);
    const customerMessage = await addMessage("customer", "Halo");

    const other = await createBusiness();

    const otherConversation = await createConversation(other.business.id);
    const otherReply = await otherConversation.addMessage("ai", "Halo juga");

    await Promise.all(
      [customerMessage.id, otherReply.id].map(async (messageId) => {
        await expect(
          client.console.conversations.rateReply({ messageId, rating: "good" })
        ).rejects.toMatchObject({ code: "AI_REPLY_NOT_FOUND" });
      })
    );
    await expect(
      db
        .select()
        .from(aiReplyRatingsTable)
        .where(eq(aiReplyRatingsTable.messageId, otherReply.id))
    ).resolves.toStrictEqual([]);
  });
});
