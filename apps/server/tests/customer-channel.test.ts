import { conversationsTable, messagesTable } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, clientFor, close } = createHarness();

const customerMessage = (chatId: string, messageId: string) => ({
  chat: { externalId: chatId },
  sender: { externalId: `user-${chatId}`, displayName: "Rina" },
  message: {
    externalId: messageId,
    text: "Is my order on its way?",
    sentAt: new Date().toISOString(),
  },
});

describe("customer channel", () => {
  afterAll(async () => {
    await close();
  });

  it("rejects a call without a valid connection key", async () => {
    const input = customerMessage("chat-1", "1");

    await expect(
      clientFor().customerChannel.receiveMessage(input)
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      clientFor("not-a-key").customerChannel.receiveMessage(input)
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects an operator channel connection", async () => {
    const { discord } = await createBusinessWithConnections(db, "Toko Contoh");

    await expect(
      clientFor(discord.key).customerChannel.receiveMessage(
        customerMessage("chat-1", "1")
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("stores customer messages in the customer's open conversation", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const client = clientFor(telegram.key);
    const chatId = crypto.randomUUID();

    await expect(
      client.customerChannel.receiveMessage(customerMessage(chatId, "1"))
    ).resolves.toStrictEqual({ status: "accepted" });
    await expect(
      client.customerChannel.receiveMessage(customerMessage(chatId, "2"))
    ).resolves.toStrictEqual({ status: "accepted" });

    const conversations = await db
      .select()
      .from(conversationsTable)
      .where(eq(conversationsTable.businessId, business.id));

    expect(conversations).toMatchObject([
      { status: "open", channel: "telegram", externalChatId: chatId },
    ]);

    const messages = await db
      .select()
      .from(messagesTable)
      .where(eq(messagesTable.conversationId, conversations[0].id))
      .orderBy(messagesTable.externalMessageId);

    expect(messages).toMatchObject([
      {
        author: "customer",
        body: "Is my order on its way?",
        externalMessageId: "1",
      },
      { author: "customer", externalMessageId: "2" },
    ]);
  });

  it("answers duplicate for a repeated message", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const client = clientFor(telegram.key);
    const input = customerMessage(crypto.randomUUID(), "42");

    await expect(
      client.customerChannel.receiveMessage(input)
    ).resolves.toStrictEqual({ status: "accepted" });
    await expect(
      client.customerChannel.receiveMessage(input)
    ).resolves.toStrictEqual({ status: "duplicate" });

    const messages = await db
      .select()
      .from(messagesTable)
      .where(eq(messagesTable.businessId, business.id));

    expect(messages).toHaveLength(1);
  });
});
