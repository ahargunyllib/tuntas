import {
  agentRunsTable,
  approvalsTable,
  businessesTable,
  conversationsTable,
  customersTable,
  DEFAULT_AI_UNAVAILABLE_HANDOVER,
  DEFAULT_DELAY_NOTICE,
  createId,
  internalNotesTable,
  messagesTable,
  operatorsTable,
  ticketsTable,
} from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  InsertTicket,
  OperatorId,
  SelectConversation,
  SelectMessage,
  SelectTicket,
} from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const MINUTE = 60_000;
const startedAt = Date.now() - 60 * MINUTE;
const minute = (offset: number) => new Date(startedAt + offset * MINUTE);

const SHIPPING_SOURCE = {
  kind: "knowledge_document",
  knowledgeDocumentId: createId("knowledgeDocument"),
  title: "Shipping",
  section: "Couriers",
} as const;

const HANDOFF = {
  customerWants: "A refund for a damaged blender",
  aiChecked: [{ finding: "Refunds need a person", source: "Returns" }],
  escalationReason: "Refunds need a person",
  suggestedNextSteps: ["Ask for a photo"],
  urgencyReason: "",
  toolCalls: [],
};

const createBusiness = async (ticketUnclaimedMinutes?: number) => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Toko Contoh", ticketUnclaimedMinutes })
    .returning();

  return { business, client: await consoleClientFor(business.id) };
};

const createConversation = async (
  businessId: BusinessId,
  customerName: string,
  at: number
) => {
  const [customer] = await db
    .insert(customersTable)
    .values({
      businessId,
      channel: "telegram",
      externalUserId: crypto.randomUUID(),
      displayName: customerName,
    })
    .returning();

  const [conversation] = await db
    .insert(conversationsTable)
    .values({
      businessId,
      customerId: customer.id,
      channel: "telegram",
      externalChatId: crypto.randomUUID(),
      createdAt: minute(at),
      lastMessageAt: minute(at),
    })
    .returning();

  return conversation;
};

const closeWith = async (
  conversationId: ConversationId,
  outcome: NonNullable<SelectConversation["outcome"]>
) => {
  await db
    .update(conversationsTable)
    .set({ status: "closed", outcome, closedAt: new Date() })
    .where(eq(conversationsTable.id, conversationId));
};

const addMessage = async (
  conversation: { id: ConversationId; businessId: BusinessId },
  author: SelectMessage["author"],
  at: number,
  operatorId: OperatorId | null = null
) => {
  const [message] = await db
    .insert(messagesTable)
    .values({
      businessId: conversation.businessId,
      conversationId: conversation.id,
      author,
      operatorId,
      body: `${author} at minute ${at}`,
      createdAt: minute(at),
    })
    .returning();

  await db
    .update(conversationsTable)
    .set({ lastMessageAt: minute(at) })
    .where(eq(conversationsTable.id, conversation.id));

  return message;
};

const addTicket = async (
  conversation: { id: ConversationId; businessId: BusinessId },
  ticket: Pick<InsertTicket, "number"> & Partial<InsertTicket>
) => {
  const [created] = await db
    .insert(ticketsTable)
    .values({
      businessId: conversation.businessId,
      conversationId: conversation.id,
      handoffSummary: HANDOFF,
      ...ticket,
    })
    .returning();

  return created;
};

const addApproval = async (
  ticket: Pick<SelectTicket, "id" | "businessId" | "conversationId">,
  status: "pending" | "approved" | "rejected"
) => {
  const [run] = await db
    .insert(agentRunsTable)
    .values({
      businessId: ticket.businessId,
      conversationId: ticket.conversationId,
      answeredThrough: minute(0),
      status: "succeeded",
      decision: "escalate",
    })
    .returning();

  await db.insert(approvalsTable).values({
    businessId: ticket.businessId,
    ticketId: ticket.id,
    agentRunId: run.id,
    toolName: "refund_order",
    input: { orderNumber: "KN-20431" },
    status,
  });
};

const sent = (message: SelectMessage) => ({
  messageId: message.id,
  body: message.body,
  sentAt: message.createdAt.toISOString(),
});

const createOperator = async (businessId: BusinessId, displayName: string) => {
  const [operator] = await db
    .insert(operatorsTable)
    .values({
      businessId,
      channel: "discord",
      externalUserId: crypto.randomUUID(),
      displayName,
    })
    .returning();

  return operator;
};

describe("console", () => {
  afterAll(async () => {
    await close();
  });

  it("serves the default Customer texts until the Business admin replaces them", async () => {
    const { client } = await createBusiness();
    const other = await createBusiness();

    await expect(client.console.customerTexts.get()).resolves.toStrictEqual({
      delayNotice: DEFAULT_DELAY_NOTICE,
      aiUnavailableHandover: DEFAULT_AI_UNAVAILABLE_HANDOVER,
    });

    const saved = await client.console.customerTexts.replace({
      delayNotice: "  Sorry, one moment.  ",
      aiUnavailableHandover: "A person will answer you here.",
    });

    expect(saved).toStrictEqual({
      delayNotice: "Sorry, one moment.",
      aiUnavailableHandover: "A person will answer you here.",
    });
    await expect(client.console.customerTexts.get()).resolves.toStrictEqual(
      saved
    );
    await expect(
      other.client.console.customerTexts.get()
    ).resolves.toStrictEqual({
      delayNotice: DEFAULT_DELAY_NOTICE,
      aiUnavailableHandover: DEFAULT_AI_UNAVAILABLE_HANDOVER,
    });
  });

  it("refuses an empty Customer text", async () => {
    const { client } = await createBusiness();

    await expect(
      client.console.customerTexts.replace({
        delayNotice: "   ",
        aiUnavailableHandover: "A person will answer you here.",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("lists the Business's Conversations, most recent Message first, with their latest Ticket", async () => {
    const { business, client } = await createBusiness();
    const other = await createBusiness();

    const rina = await createConversation(business.id, "Rina", 0);
    await addMessage(rina, "customer", 1);
    await addMessage(rina, "ai", 2);
    await addTicket(rina, {
      number: 1001,
      status: "resolved",
      createdAt: minute(1),
    });
    await addTicket(rina, { number: 1002, createdAt: minute(3) });

    const budi = await createConversation(business.id, "Budi", 4);
    await addMessage(budi, "customer", 5);

    await createConversation(other.business.id, "Sari", 6);

    await expect(client.console.conversations.list({})).resolves.toStrictEqual({
      conversations: [
        {
          conversationId: budi.id,
          customerName: "Budi",
          channel: "telegram",
          outcome: null,
          messageCount: 1,
          startedAt: minute(4).toISOString(),
          lastMessageAt: minute(5).toISOString(),
          ticketNumber: null,
        },
        {
          conversationId: rina.id,
          customerName: "Rina",
          channel: "telegram",
          outcome: null,
          messageCount: 2,
          startedAt: minute(0).toISOString(),
          lastMessageAt: minute(2).toISOString(),
          ticketNumber: "TCK-1002",
        },
      ],
      nextCursor: null,
    });
  });

  it("pages through every Conversation once, newest first, when two share a last Message time", async () => {
    const { business, client } = await createBusiness();

    const created = await Promise.all(
      [0, 1, 2, 2, 3].map(
        async (at, index) =>
          await createConversation(business.id, `Customer ${index}`, at)
      )
    );

    const pageThrough = async (
      cursor: Parameters<
        typeof client.console.conversations.list
      >[0]["cursor"] = null,
      seen: string[] = []
    ): Promise<string[]> => {
      const page = await client.console.conversations.list({
        cursor,
        pageSize: 2,
      });

      const ids = [...seen, ...page.conversations.map((c) => c.conversationId)];

      return page.nextCursor === null
        ? ids
        : await pageThrough(page.nextCursor, ids);
    };

    const ids = await pageThrough();
    const [oldest, , tiedFirst, tiedSecond, newest] = created;

    expect(ids.toSorted()).toStrictEqual(
      created.map(({ id }) => id).toSorted()
    );
    expect(ids[0]).toBe(newest.id);
    expect(ids.slice(1, 3).toSorted()).toStrictEqual(
      [tiedFirst.id, tiedSecond.id].toSorted()
    );
    expect(ids.at(-1)).toBe(oldest.id);
  });

  it("lists only the Conversations with the chosen Outcome", async () => {
    const { business, client } = await createBusiness();

    const answered = await createConversation(business.id, "Rina", 0);
    await closeWith(answered.id, "ai_answered");
    const escalated = await createConversation(business.id, "Budi", 1);
    await closeWith(escalated.id, "escalated");
    const abandoned = await createConversation(business.id, "Sari", 2);
    await closeWith(abandoned.id, "abandoned");
    await createConversation(business.id, "Dewi", 3);

    const listed = async (outcome: SelectConversation["outcome"]) => {
      const page = await client.console.conversations.list({ outcome });

      return page.conversations.map(({ conversationId }) => conversationId);
    };

    await expect(listed("ai_answered")).resolves.toStrictEqual([answered.id]);
    await expect(listed("escalated")).resolves.toStrictEqual([escalated.id]);
    await expect(listed("abandoned")).resolves.toStrictEqual([abandoned.id]);
    await expect(listed(null)).resolves.toHaveLength(4);
  });

  it("finds Conversations by any part of the Customer's name, ignoring case, beyond the first page", async () => {
    const { business, client } = await createBusiness();

    const older = await createConversation(business.id, "Rina Wulandari", 0);
    await createConversation(business.id, "Budi", 1);
    await createConversation(business.id, "Sari", 2);
    const newer = await createConversation(business.id, "Karina", 3);

    const first = await client.console.conversations.list({
      customerName: " RINA ",
      pageSize: 1,
    });

    expect(
      first.conversations.map(({ conversationId }) => conversationId)
    ).toStrictEqual([newer.id]);

    const second = await client.console.conversations.list({
      customerName: "rina",
      pageSize: 1,
      cursor: first.nextCursor,
    });

    expect(
      second.conversations.map(({ conversationId }) => conversationId)
    ).toStrictEqual([older.id]);
    expect(second.nextCursor).toBeNull();
  });

  it("matches % and _ in a Customer name search literally", async () => {
    const { business, client } = await createBusiness();

    await createConversation(business.id, "Promo 100%", 0);
    await createConversation(business.id, "Promo 1000", 1);
    await createConversation(business.id, "Budi_Santoso", 2);
    await createConversation(business.id, "BudiXSantoso", 3);

    const names = async (customerName: string) => {
      const page = await client.console.conversations.list({ customerName });

      return page.conversations
        .map((summary) => summary.customerName)
        .toSorted();
    };

    await expect(names("100%")).resolves.toStrictEqual(["Promo 100%"]);
    await expect(names("i_s")).resolves.toStrictEqual(["Budi_Santoso"]);
  });

  it("combines the Outcome filter with the Customer name search", async () => {
    const { business, client } = await createBusiness();

    const escalated = await createConversation(business.id, "Rina", 0);
    await closeWith(escalated.id, "escalated");
    const answered = await createConversation(business.id, "Rina", 1);
    await closeWith(answered.id, "ai_answered");
    const otherCustomer = await createConversation(business.id, "Budi", 2);
    await closeWith(otherCustomer.id, "escalated");

    const page = await client.console.conversations.list({
      outcome: "escalated",
      customerName: "rin",
    });

    expect(
      page.conversations.map(({ conversationId }) => conversationId)
    ).toStrictEqual([escalated.id]);
  });

  it("rejects a Customer name search that is only spaces", async () => {
    const { client } = await createBusiness();

    await expect(
      client.console.conversations.list({ customerName: "   " })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("shows each Message in order, with the decision and sources of the Agent run behind an AI Message", async () => {
    const { business, client } = await createBusiness();
    const ayu = await createOperator(business.id, "Ayu");
    const conversation = await createConversation(business.id, "Rina", 0);

    const asked = await addMessage(conversation, "customer", 1);
    const replied = await addMessage(conversation, "ai", 2);
    const delayed = await addMessage(conversation, "system", 3);
    const handedOver = await addMessage(conversation, "ai", 4);
    const answered = await addMessage(conversation, "operator", 5, ayu.id);

    const run = {
      businessId: business.id,
      conversationId: conversation.id,
      answeredThrough: minute(1),
    };

    await db.insert(agentRunsTable).values([
      {
        ...run,
        status: "succeeded",
        decision: "reply",
        sources: [SHIPPING_SOURCE],
        messageId: replied.id,
      },
      { ...run, status: "failed", decision: null, messageId: handedOver.id },
    ]);
    await addTicket(conversation, { number: 1001 });

    await expect(
      client.console.conversations.get({ conversationId: conversation.id })
    ).resolves.toStrictEqual({
      conversationId: conversation.id,
      customerName: "Rina",
      channel: "telegram",
      outcome: null,
      messageCount: 5,
      startedAt: minute(0).toISOString(),
      lastMessageAt: minute(5).toISOString(),
      ticketNumber: "TCK-1001",
      messages: [
        { ...sent(asked), author: "customer" },
        {
          ...sent(replied),
          author: "ai",
          agentRun: { decision: "reply", sources: [SHIPPING_SOURCE] },
          rating: null,
        },
        { ...sent(delayed), author: "system" },
        {
          ...sent(handedOver),
          author: "ai",
          agentRun: { decision: "escalate", sources: [] },
          rating: null,
        },
        { ...sent(answered), author: "operator", operatorName: "Ayu" },
      ],
    });
  });

  it("doesn't show another Business's Conversation", async () => {
    const { client } = await createBusiness();
    const other = await createBusiness();
    const conversation = await createConversation(other.business.id, "Sari", 0);

    await expect(
      client.console.conversations.get({ conversationId: conversation.id })
    ).rejects.toMatchObject({ code: "CONVERSATION_NOT_FOUND" });
  });

  it("queues Open and In progress Tickets by urgency, then oldest first", async () => {
    const { business, client } = await createBusiness();
    const other = await createBusiness();
    const ayu = await createOperator(business.id, "Ayu");
    const conversation = await createConversation(business.id, "Rina", 0);

    await addTicket(conversation, { number: 1001, createdAt: minute(1) });
    await addTicket(conversation, {
      number: 1002,
      urgency: "high",
      createdAt: minute(2),
    });
    await addTicket(conversation, {
      number: 1003,
      status: "in_progress",
      ownerId: ayu.id,
      createdAt: minute(0),
    });
    await addTicket(conversation, { number: 1004, status: "resolved" });
    await addTicket(conversation, { number: 1005, urgency: "low" });
    await addTicket(await createConversation(other.business.id, "Sari", 0), {
      number: 1001,
    });

    const queue = await client.console.tickets.queue();

    expect(
      queue.tickets.map(
        ({ openedAt: _openedAt, queuedAt: _queuedAt, ...ticket }) => ticket
      )
    ).toStrictEqual(
      [
        { ticketNumber: "TCK-1002", urgency: "high" },
        { ticketNumber: "TCK-1003", status: "in_progress", ownerName: "Ayu" },
        { ticketNumber: "TCK-1001" },
        { ticketNumber: "TCK-1005", urgency: "low" },
      ].map((ticket) => ({
        status: "open",
        urgency: "normal",
        ownerName: null,
        customerName: "Rina",
        escalationCategory: null,
        approvalPending: false,
        conversationId: conversation.id,
        ...ticket,
      }))
    );
  });

  it("shows why each queued Ticket escalated, whether its Approval is pending, and when it entered the Queue", async () => {
    const { business, client } = await createBusiness(45);
    const conversation = await createConversation(business.id, "Rina", 0);

    const pending = await addTicket(conversation, {
      number: 1001,
      escalationCategory: "needs_action",
      createdAt: minute(1),
    });

    const decided = await addTicket(conversation, {
      number: 1002,
      escalationCategory: "missing_knowledge",
      createdAt: minute(2),
    });

    const released = await addTicket(conversation, {
      number: 1003,
      createdAt: minute(3),
      queuedAt: minute(40),
    });

    await addApproval(pending, "pending");
    await addApproval(decided, "rejected");

    const queue = await client.console.tickets.queue();

    expect(queue.unclaimedMinutes).toBe(45);
    expect(queue.tickets).toMatchObject([
      {
        ticketNumber: "TCK-1001",
        escalationCategory: "needs_action",
        approvalPending: true,
        queuedAt: pending.queuedAt.toISOString(),
      },
      {
        ticketNumber: "TCK-1002",
        escalationCategory: "missing_knowledge",
        approvalPending: false,
      },
      {
        ticketNumber: "TCK-1003",
        escalationCategory: null,
        approvalPending: false,
        openedAt: released.createdAt.toISOString(),
        queuedAt: minute(40).toISOString(),
      },
    ]);
  });

  it("shows a Ticket with its Handoff summary by Ticket number, only within the Business", async () => {
    const { business, client } = await createBusiness();
    const other = await createBusiness();
    const conversation = await createConversation(business.id, "Rina", 0);

    const ticket = await addTicket(conversation, {
      number: 1001,
      status: "closed",
      urgency: "high",
      escalationCategory: "missing_knowledge",
    });

    await expect(
      client.console.tickets.get({ ticketNumber: "TCK-1001" })
    ).resolves.toStrictEqual({
      ticketNumber: "TCK-1001",
      status: "closed",
      urgency: "high",
      ownerName: null,
      customerName: "Rina",
      escalationCategory: "missing_knowledge",
      approvalPending: false,
      openedAt: ticket.createdAt.toISOString(),
      queuedAt: ticket.queuedAt.toISOString(),
      conversationId: conversation.id,
      previousTicketNumber: null,
      handoffSummary: HANDOFF,
      internalNotes: [],
    });

    await expect(
      client.console.tickets.get({ ticketNumber: "TCK-1002" })
    ).rejects.toMatchObject({ code: "TICKET_NOT_FOUND" });
    await expect(
      client.console.tickets.get({ ticketNumber: "TCK-99999999999" })
    ).rejects.toMatchObject({ code: "TICKET_NOT_FOUND" });

    await expect(
      other.client.console.tickets.get({ ticketNumber: "TCK-1001" })
    ).rejects.toMatchObject({ code: "TICKET_NOT_FOUND" });
  });

  it("names the Customer's previous Ticket, and keeps it out of the Queue", async () => {
    const { business, client } = await createBusiness();
    const conversation = await createConversation(business.id, "Rina", 0);

    const previous = await addTicket(conversation, {
      number: 1001,
      status: "closed",
    });

    await addTicket(conversation, {
      number: 1002,
      previousTicketId: previous.id,
    });

    await expect(
      client.console.tickets.get({ ticketNumber: "TCK-1002" })
    ).resolves.toMatchObject({ previousTicketNumber: "TCK-1001" });

    const { tickets } = await client.console.tickets.queue();

    expect(tickets).toHaveLength(1);
    expect(tickets[0]).not.toHaveProperty("previousTicketNumber");
  });

  it("shows a Ticket's Internal notes oldest first, with each author's name", async () => {
    const { business, client } = await createBusiness();
    const conversation = await createConversation(business.id, "Rina", 0);
    const ticket = await addTicket(conversation, { number: 1001 });
    const other = await addTicket(conversation, { number: 1002 });
    const sari = await createOperator(business.id, "Sari");
    const budi = await createOperator(business.id, "Budi");

    const [later, earlier] = await db
      .insert(internalNotesTable)
      .values(
        [
          {
            ticketId: ticket.id,
            operator: budi,
            body: "Refund approved",
            at: 5,
          },
          {
            ticketId: ticket.id,
            operator: sari,
            body: "Check the photo",
            at: 3,
          },
          { ticketId: other.id, operator: sari, body: "Other ticket", at: 4 },
        ].map((note) => ({
          businessId: business.id,
          ticketId: note.ticketId,
          operatorId: note.operator.id,
          body: note.body,
          externalChannel: "discord" as const,
          externalMessageId: crypto.randomUUID(),
          createdAt: minute(note.at),
        }))
      )
      .returning();

    const shown = await client.console.tickets.get({
      ticketNumber: "TCK-1001",
    });

    expect(shown.internalNotes).toStrictEqual([
      {
        internalNoteId: earlier.id,
        operatorName: "Sari",
        body: "Check the photo",
        writtenAt: minute(3).toISOString(),
      },
      {
        internalNoteId: later.id,
        operatorName: "Budi",
        body: "Refund approved",
        writtenAt: minute(5).toISOString(),
      },
    ]);
  });
});
