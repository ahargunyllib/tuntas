import {
  agentRunsTable,
  businessesTable,
  conversationsTable,
  customersTable,
  DEFAULT_CUSTOMER_RATING_PROMPT,
  eventsTable,
  messagesTable,
  outboxCommandsTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId, ConversationId, SelectTicket } from "@tuntas/db";
import { and, asc, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import {
  closeConversation,
  closeIdleConversations,
} from "../src/modules/conversations/service.ts";
import { nextDelivery } from "../src/modules/outbox/service.ts";
import { closeTicket } from "../src/modules/tickets/service.ts";
import { modelAnswering, REPLY } from "./fake-model.ts";
import { createHarness, createTicket } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, outboxRelay, tools, clientFor, close } = createHarness();

const HOURS_AGO = (hours: number) =>
  new Date(Date.now() - hours * 60 * 60 * 1000);

const conversationOf = async (conversationId: ConversationId) => {
  const [conversation] = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.id, conversationId));

  return conversation;
};

const ratingPromptsOf = async (businessId: BusinessId) =>
  await db
    .select({ payload: outboxCommandsTable.payload })
    .from(outboxCommandsTable)
    .where(
      and(
        eq(outboxCommandsTable.businessId, businessId),
        eq(outboxCommandsTable.channel, "telegram"),
        eq(outboxCommandsTable.kind, "ask_for_rating")
      )
    );

const setUpConversation = async (lastMessageAt: Date) => {
  const { business, telegram } = await createBusinessWithConnections(
    db,
    "Toko Contoh"
  );

  const { ticket, conversation, chatId } = await createTicket(db, business.id);
  await db.delete(ticketsTable).where(eq(ticketsTable.id, ticket.id));
  await db
    .update(conversationsTable)
    .set({ lastMessageAt })
    .where(eq(conversationsTable.id, conversation.id));

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(eq(customersTable.id, conversation.customerId));

  const say = async (author: "customer" | "ai", body: string, at: Date) => {
    await db.insert(messagesTable).values({
      businessId: business.id,
      conversationId: conversation.id,
      author,
      body,
      createdAt: at,
    });
  };

  const aiAnswered = async (answeredThrough: Date) => {
    await db.insert(agentRunsTable).values({
      businessId: business.id,
      conversationId: conversation.id,
      status: "succeeded",
      attempts: 1,
      answeredThrough,
      decision: "reply",
    });
  };

  const sendFromCustomer = async (messageId: string, text: string) =>
    await clientFor(telegram.key).customerChannel.receiveMessage({
      chat: { externalId: chatId },
      sender: { externalId: customer.externalUserId, displayName: "Rina" },
      message: {
        externalId: messageId,
        text,
        sentAt: new Date().toISOString(),
      },
    });

  const openTicket = async (status: SelectTicket["status"]) => {
    const [opened] = await db
      .insert(ticketsTable)
      .values({
        businessId: business.id,
        conversationId: conversation.id,
        number: 1001,
        status,
        handoffSummary: {
          customerWants: "A refund",
          aiChecked: [],
          escalationReason: "Refunds need a person",
          suggestedNextSteps: [],
          urgencyReason: "",
          toolCalls: [],
        },
      })
      .returning();

    return opened;
  };

  return {
    business,
    customer,
    conversation,
    chatId,
    say,
    aiAnswered,
    sendFromCustomer,
    openTicket,
  };
};

const nextDeliveryOnceTheDatabaseClockCatchesUp = async (
  businessId: BusinessId
) =>
  await vi.waitFor(async () => {
    const next = await nextDelivery(db, { businessId, channel: "telegram" });
    expect(next.status).toBe("ready");

    return next;
  });

describe("closing a Conversation", () => {
  afterAll(async () => {
    await close();
  });

  it("closes a Conversation the AI answered after the Business's idle time, as answered by the AI", async () => {
    const { conversation, say, aiAnswered } = await setUpConversation(
      HOURS_AGO(25)
    );

    await say("customer", "Kapan pesanan saya dikirim?", HOURS_AGO(25.1));
    await aiAnswered(HOURS_AGO(25.1));
    await say("ai", REPLY.message, HOURS_AGO(25));

    await closeIdleConversations(db);

    await expect(conversationOf(conversation.id)).resolves.toMatchObject({
      status: "closed",
      outcome: "ai_answered",
    });
    await expect(
      db
        .select({ type: eventsTable.type, data: eventsTable.data })
        .from(eventsTable)
        .where(eq(eventsTable.subjectId, conversation.id))
    ).resolves.toStrictEqual([
      {
        type: "conversation.closed",
        data: { outcome: "ai_answered", reason: "idle_time" },
      },
    ]);
  });

  it("asks the Customer once, in the Business's words, to rate a Conversation the AI answered", async () => {
    const { business, conversation, chatId, say, aiAnswered } =
      await setUpConversation(HOURS_AGO(25));

    await db
      .update(businessesTable)
      .set({ customerRatingPrompt: "Bagaimana layanan kami?" })
      .where(eq(businessesTable.id, business.id));

    await say("customer", "Kapan pesanan saya dikirim?", HOURS_AGO(25.1));
    await aiAnswered(HOURS_AGO(25.1));
    await say("ai", REPLY.message, HOURS_AGO(25));

    await closeIdleConversations(db);
    await closeIdleConversations(db);

    await expect(ratingPromptsOf(business.id)).resolves.toStrictEqual([
      {
        payload: {
          chatId,
          conversationId: conversation.id,
          text: "Bagaimana layanan kami?",
        },
      },
    ]);
    await expect(
      nextDeliveryOnceTheDatabaseClockCatchesUp(business.id)
    ).resolves.toMatchObject({
      status: "ready",
      command: {
        kind: "ask_for_rating",
        chatId,
        conversationId: conversation.id,
        text: "Bagaimana layanan kami?",
      },
    });
  });

  it("closes a Conversation as abandoned when the Customer wrote after the AI's last answer", async () => {
    const { business, conversation, say, aiAnswered } = await setUpConversation(
      HOURS_AGO(25)
    );

    await say("customer", "Kapan pesanan saya dikirim?", HOURS_AGO(26));
    await aiAnswered(HOURS_AGO(26));
    await say("customer", "Halo?", HOURS_AGO(25));

    await closeIdleConversations(db);

    await expect(conversationOf(conversation.id)).resolves.toMatchObject({
      status: "closed",
      outcome: "abandoned",
    });
    await expect(ratingPromptsOf(business.id)).resolves.toStrictEqual([]);
  });

  it("keeps a Conversation open before the Business's idle time", async () => {
    const { business, conversation } = await setUpConversation(HOURS_AGO(3));
    await db
      .update(businessesTable)
      .set({ conversationIdleHours: 4 })
      .where(eq(businessesTable.id, business.id));

    await closeIdleConversations(db);

    await expect(conversationOf(conversation.id)).resolves.toMatchObject({
      status: "open",
      outcome: null,
    });
  });

  it.each(["open", "in_progress", "waiting_on_customer", "resolved"] as const)(
    "keeps a Conversation with a %s Ticket open past the idle time",
    async (status) => {
      const { conversation, openTicket } = await setUpConversation(
        HOURS_AGO(72)
      );

      await openTicket(status);

      await closeIdleConversations(db);

      await expect(conversationOf(conversation.id)).resolves.toMatchObject({
        status: "open",
      });
    }
  );

  it("asks the Customer once to rate a Conversation whose Ticket is Closed", async () => {
    const { business, conversation, chatId, openTicket } =
      await setUpConversation(HOURS_AGO(72));

    const ticket = await openTicket("resolved");

    const closed = await closeTicket(db, ticket.id);
    await closeTicket(db, ticket.id);

    expect(closed.isOk() && closed.value.customerTarget).toStrictEqual({
      businessId: business.id,
      channel: "telegram",
    });
    await expect(ratingPromptsOf(business.id)).resolves.toStrictEqual([
      {
        payload: {
          chatId,
          conversationId: conversation.id,
          text: DEFAULT_CUSTOMER_RATING_PROMPT,
        },
      },
    ]);
  });

  it("closes the Conversation as escalated when its Ticket is Closed, and the Customer's next Message starts a new Conversation that the AI answers", async () => {
    const { business, customer, conversation, openTicket, sendFromCustomer } =
      await setUpConversation(HOURS_AGO(72));

    const ticket = await openTicket("resolved");

    const closed = await closeTicket(db, ticket.id);

    expect(closed.isOk()).toBeTruthy();
    await expect(conversationOf(conversation.id)).resolves.toMatchObject({
      status: "closed",
      outcome: "escalated",
    });

    await sendFromCustomer("1", "Kapan pesanan saya dikirim?");

    const conversations = await db
      .select()
      .from(conversationsTable)
      .where(eq(conversationsTable.customerId, customer.id))
      .orderBy(asc(conversationsTable.createdAt));

    expect(conversations).toMatchObject([
      { id: conversation.id, status: "closed" },
      { status: "open" },
    ]);

    await expect(
      runConversation(
        {
          db,
          model: modelAnswering(REPLY),
          outboxRelay,
          tools,
          settings: { quietMs: 0, runTimeoutMs: 5000, retryDelaysMs: [0, 0] },
        },
        conversations[1].id,
        new AbortController().signal
      )
    ).resolves.toBe("replied");
    await expect(
      db
        .select({ type: eventsTable.type })
        .from(eventsTable)
        .where(
          and(
            eq(eventsTable.businessId, business.id),
            eq(eventsTable.subjectId, ticket.id)
          )
        )
    ).resolves.toStrictEqual([{ type: "ticket.closed" }]);
  });

  it("puts a Customer Message into a new Conversation when the old one closes while the Message arrives", async () => {
    const { customer, conversation, sendFromCustomer } =
      await setUpConversation(HOURS_AGO(25));

    const release = Promise.withResolvers<"released">();

    const closing = db.transaction(async (tx) => {
      await closeConversation(tx, conversation.id, "abandoned", "idle_time");
      await release.promise;
    });

    const receiving = sendFromCustomer("1", "Masih ada stok?");
    setTimeout(() => {
      release.resolve("released");
    }, 100);
    await closing;

    await expect(receiving).resolves.toStrictEqual({ status: "accepted" });

    const messages = await db
      .select({
        conversationId: messagesTable.conversationId,
        status: conversationsTable.status,
      })
      .from(messagesTable)
      .innerJoin(
        conversationsTable,
        eq(conversationsTable.id, messagesTable.conversationId)
      )
      .where(eq(conversationsTable.customerId, customer.id));

    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ status: "open" });
    expect(messages[0].conversationId).not.toBe(conversation.id);
  });

  it.each(["open", "in_progress", "waiting_on_customer", "closed"] as const)(
    "refuses to close a %s Ticket",
    async (status) => {
      const { conversation, openTicket } = await setUpConversation(new Date());
      const ticket = await openTicket(status);

      const closed = await closeTicket(db, ticket.id);

      expect(closed.isErr() && closed.error._tag).toBe("TicketNotResolved");
      await expect(conversationOf(conversation.id)).resolves.toMatchObject({
        status: "open",
      });
    }
  );
});
