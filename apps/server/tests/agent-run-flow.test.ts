import { conversationsTable, knowledgeDocumentsTable } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { modelAnswering, REPLY } from "./fake-model.ts";
import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, outboxRelay, tools, agentRunWakes, clientFor, close } =
  createHarness();

const settings = { quietMs: 0, runTimeoutMs: 5000, retryDelaysMs: [0, 0] };

describe("a Customer Message answered by an Agent run", () => {
  afterAll(async () => {
    await close();
  });

  it("goes from receiveMessage to a send_message on the customer channel's outbox stream", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    await db.insert(knowledgeDocumentsTable).values({
      businessId: business.id,
      title: "Kebijakan toko",
      body: "## Pengiriman\nPesanan dikirim dalam 2 hari kerja.",
    });

    const client = clientFor(telegram.key);
    const streaming = new AbortController();

    const stream = await client.outbox.stream(undefined, {
      signal: streaming.signal,
    });

    await client.customerChannel.receiveMessage({
      chat: { externalId: "chat-9" },
      sender: { externalId: "user-9", displayName: "Rina" },
      message: {
        externalId: "1",
        text: "Kapan pesanan saya dikirim?",
        sentAt: new Date().toISOString(),
      },
    });

    const [conversation] = await db
      .select({ id: conversationsTable.id })
      .from(conversationsTable)
      .where(eq(conversationsTable.businessId, business.id));

    await expect(
      runConversation(
        { db, model: modelAnswering(REPLY), outboxRelay, tools, settings },
        conversation.id,
        new AbortController().signal
      )
    ).resolves.toBe("replied");

    const { value } = await stream.next();
    streaming.abort();

    expect(agentRunWakes.count).toBe(1);
    expect(value).toMatchObject({
      kind: "send_message",
      chatId: "chat-9",
      text: REPLY.message,
    });
  });
});
