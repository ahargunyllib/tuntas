import {
  eventsTable,
  agentRunsTable,
  businessesTable,
  conversationsTable,
  createDB,
  DEFAULT_AI_UNAVAILABLE_HANDOVER,
  DEFAULT_DELAY_NOTICE,
  customersTable,
  knowledgeDocumentsTable,
  qaEntriesTable,
  messagesTable,
  outboxCommandsTable,
  TICKET_STATUSES,
  ticketsTable,
} from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  InsertBusiness,
  SelectMessage,
} from "@tuntas/db";
import { testDatabaseUrl } from "@tuntas/db/testing";
import { asc, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import type { WideEvent } from "evlog";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vite-plus/test";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import type { AgentRunSettings } from "../src/modules/agent-runs/service.ts";
import { receiveCustomerMessage } from "../src/modules/customer-channel/service.ts";
import { storedOutboxCommandSchema } from "../src/modules/outbox/commands.ts";
import type { OutboxTarget } from "../src/modules/outbox/relay.ts";
import type { FakeModel } from "./fake-model.ts";
import {
  ESCALATION,
  failingModel,
  failingModelAfter,
  FAKE_COST_USD,
  FAKE_USAGE,
  hangingModel,
  modelAnswering,
  modelAnsweringAfter,
  modelAnsweringInvalidly,
  REPLY,
} from "./fake-model.ts";
import { testToolAccess } from "./tool-access.ts";

const pool = new Pool({ connectionString: testDatabaseUrl(), max: 4 });
const db = createDB(pool);

const events: WideEvent[] = [];

initLogger({
  silent: true,
  drain: ({ event }) => {
    events.push(event);
  },
});

const settings: AgentRunSettings = {
  quietMs: 3000,
  runTimeoutMs: 5000,
  retryDelaysMs: [0, 0],
};

const KNOWLEDGE = [
  "## Pengiriman",
  "Pesanan dikirim dalam 2 hari kerja.",
  "## Pengembalian",
  "Barang bisa dikembalikan dalam 7 hari.",
].join("\n");

const SECONDS_AGO = (seconds: number) => new Date(Date.now() - seconds * 1000);

interface SeedMessage {
  author: SelectMessage["author"];
  body: string;
  at: Date;
}

type CustomerTexts = Pick<
  InsertBusiness,
  "delayNotice" | "aiUnavailableHandover"
>;

const seedConversation = async (
  messages: SeedMessage[],
  customerTexts: CustomerTexts = {}
) => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Toko Contoh", ...customerTexts })
    .returning();

  const [knowledgeDocument] = await db
    .insert(knowledgeDocumentsTable)
    .values({
      businessId: business.id,
      title: "Kebijakan toko",
      body: KNOWLEDGE,
    })
    .returning();

  const [customer] = await db
    .insert(customersTable)
    .values({
      businessId: business.id,
      channel: "telegram",
      externalUserId: crypto.randomUUID(),
      displayName: "Rina",
    })
    .returning();

  const [conversation] = await db
    .insert(conversationsTable)
    .values({
      businessId: business.id,
      customerId: customer.id,
      channel: "telegram",
      externalChatId: `chat-${crypto.randomUUID()}`,
    })
    .returning();

  await db.insert(messagesTable).values(
    messages.map((message) => ({
      businessId: business.id,
      conversationId: conversation.id,
      author: message.author,
      body: message.body,
      createdAt: message.at,
    }))
  );

  return { business, customer, conversation, knowledgeDocument };
};

const customerSendsDuringRun =
  (
    seeded: Awaited<ReturnType<typeof seedConversation>>,
    externalId: string,
    text: string
  ) =>
  async () => {
    await receiveCustomerMessage(
      db,
      { businessId: seeded.business.id, channel: "telegram" },
      {
        chat: { externalId: seeded.conversation.externalChatId },
        sender: {
          externalId: seeded.customer.externalUserId,
          displayName: "Rina",
        },
        message: { externalId, text },
      }
    );
  };

const customerAsked = (body: string, at = SECONDS_AGO(10)): SeedMessage => ({
  author: "customer",
  body,
  at,
});

const notified: OutboxTarget[] = [];

const tools = testToolAccess();

const outboxRelay = {
  notify: (target: OutboxTarget) => {
    notified.push(target);
  },
};

const run = async (
  conversationId: ConversationId,
  model: FakeModel,
  signal = new AbortController().signal,
  runSettings = settings
) =>
  await runConversation(
    { db, model, outboxRelay, tools, settings: runSettings },
    conversationId,
    signal
  );

const messagesOf = async (conversationId: ConversationId) =>
  await db
    .select({ author: messagesTable.author, body: messagesTable.body })
    .from(messagesTable)
    .where(eq(messagesTable.conversationId, conversationId))
    .orderBy(asc(messagesTable.createdAt));

const commandsOf = async (businessId: BusinessId) => {
  const rows = await db
    .select()
    .from(outboxCommandsTable)
    .where(eq(outboxCommandsTable.businessId, businessId))
    .orderBy(asc(outboxCommandsTable.sequence));

  return rows.map((row) => ({
    channel: row.channel,
    command: storedOutboxCommandSchema.parse({
      ...row.payload,
      kind: row.kind,
    }),
  }));
};

const eventsAbout = async (subjectId: string) =>
  await db
    .select({ type: eventsTable.type, data: eventsTable.data })
    .from(eventsTable)
    .where(eq(eventsTable.subjectId, subjectId));

const runsOf = async (conversationId: ConversationId) =>
  await db
    .select()
    .from(agentRunsTable)
    .where(eq(agentRunsTable.conversationId, conversationId));

const sentBy = async (conversationId: ConversationId) =>
  await db
    .select({
      sources: agentRunsTable.sources,
      author: messagesTable.author,
      body: messagesTable.body,
    })
    .from(agentRunsTable)
    .innerJoin(messagesTable, eq(messagesTable.id, agentRunsTable.messageId))
    .where(eq(agentRunsTable.conversationId, conversationId));

describe(runConversation, () => {
  beforeEach(() => {
    events.length = 0;
    notified.length = 0;
  });

  afterAll(async () => {
    await pool.end();
    await tools.http[Symbol.asyncDispose]();
  });

  it("replies from the knowledge document and queues the reply for the customer channel", async () => {
    const { business, conversation } = await seedConversation([
      customerAsked("Kapan pesanan saya dikirim?"),
    ]);

    const model = modelAnswering(REPLY);

    await expect(run(conversation.id, model)).resolves.toBe("replied");

    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain(
      "Pesanan dikirim dalam 2 hari kerja."
    );
    await expect(messagesOf(conversation.id)).resolves.toStrictEqual([
      { author: "customer", body: "Kapan pesanan saya dikirim?" },
      { author: "ai", body: REPLY.message },
    ]);

    await expect(commandsOf(business.id)).resolves.toStrictEqual([
      {
        channel: "telegram",
        command: {
          kind: "send_message",
          chatId: conversation.externalChatId,
          text: REPLY.message,
        },
      },
    ]);
    await expect(runsOf(conversation.id)).resolves.toMatchObject([
      {
        status: "succeeded",
        decision: "reply",
        attempts: 1,
        model: "fake/decider",
        ...FAKE_USAGE,
        costUsd: FAKE_COST_USD,
        error: null,
      },
    ]);
  });

  it("escalates with a Handoff summary when the knowledge document doesn't answer", async () => {
    const { business, conversation } = await seedConversation([
      customerAsked("Blender saya rusak, saya mau refund."),
    ]);

    await expect(
      run(conversation.id, modelAnswering(ESCALATION))
    ).resolves.toBe("escalated");

    const [ticket] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.conversationId, conversation.id));

    const { urgency, category, ...aiSummary } = ESCALATION.handoff;
    const summary = { ...aiSummary, toolCalls: [] };

    expect(ticket).toMatchObject({
      number: 1001,
      status: "open",
      urgency,
      escalationCategory: category,
      handoffSummary: summary,
    });
    await expect(eventsAbout(ticket.id)).resolves.toStrictEqual([
      {
        type: "ticket.opened",
        data: { reason: "escalation", urgency, category },
      },
    ]);

    await expect(commandsOf(business.id)).resolves.toStrictEqual([
      {
        channel: "discord",
        command: {
          kind: "open_ticket",
          ticketId: ticket.id,
          ticketNumber: "TCK-1001",
          customerName: "Rina",
          urgency: "high",
          summary,
          previousTicketNumber: null,
          proposedAction: null,
        },
      },
      {
        channel: "telegram",
        command: {
          kind: "send_message",
          chatId: conversation.externalChatId,
          text: ESCALATION.message,
        },
      },
    ]);
    expect(notified).toStrictEqual([
      { businessId: business.id, channel: "telegram" },
      { businessId: business.id, channel: "discord" },
    ]);
  });

  it("links a new Ticket to the Customer's last Closed Ticket, not another Customer's", async () => {
    const { business, customer, conversation } = await seedConversation([
      customerAsked("Blendernya rusak lagi."),
    ]);

    const [otherCustomer] = await db
      .insert(customersTable)
      .values({
        businessId: business.id,
        channel: "telegram",
        externalUserId: crypto.randomUUID(),
        displayName: "Budi",
      })
      .returning();

    const closedTicket = async (
      customerId: typeof customer.id,
      number: number,
      closedAt: Date
    ) => {
      const [earlier] = await db
        .insert(conversationsTable)
        .values({
          businessId: business.id,
          customerId,
          channel: "telegram",
          externalChatId: `chat-${crypto.randomUUID()}`,
          status: "closed",
        })
        .returning();

      const [ticket] = await db
        .insert(ticketsTable)
        .values({
          businessId: business.id,
          conversationId: earlier.id,
          number,
          status: "closed",
          closedAt,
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

      return ticket;
    };

    await closedTicket(customer.id, 1001, SECONDS_AGO(3600));
    const last = await closedTicket(customer.id, 1002, SECONDS_AGO(600));
    await closedTicket(otherCustomer.id, 1003, SECONDS_AGO(60));
    await db
      .update(businessesTable)
      .set({ lastTicketNumber: 1003 })
      .where(eq(businessesTable.id, business.id));

    await run(conversation.id, modelAnswering(ESCALATION));

    const [ticket] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.conversationId, conversation.id));

    expect(ticket).toMatchObject({ number: 1004, previousTicketId: last.id });
    await expect(commandsOf(business.id)).resolves.toMatchObject([
      {
        command: {
          kind: "open_ticket",
          ticketNumber: "TCK-1004",
          previousTicketNumber: "TCK-1002",
        },
      },
      { command: { kind: "send_message" } },
    ]);
  });

  it("records the Knowledge document and section each run named as its sources, and the Message it sent", async () => {
    const replied = await seedConversation([
      customerAsked("Kapan pesanan saya dikirim?"),
    ]);

    const escalated = await seedConversation([
      customerAsked("Blender saya rusak, saya mau refund."),
    ]);

    await run(replied.conversation.id, modelAnswering(REPLY));
    await run(escalated.conversation.id, modelAnswering(ESCALATION));

    const sourceOf = (
      { knowledgeDocument }: Awaited<ReturnType<typeof seedConversation>>,
      section: string
    ) => ({
      kind: "knowledge_document",
      knowledgeDocumentId: knowledgeDocument.id,
      title: "Kebijakan toko",
      section,
    });

    await expect(sentBy(replied.conversation.id)).resolves.toStrictEqual([
      {
        sources: [sourceOf(replied, "Pengiriman")],
        author: "ai",
        body: REPLY.message,
      },
    ]);
    await expect(sentBy(escalated.conversation.id)).resolves.toStrictEqual([
      {
        sources: [sourceOf(escalated, "Pengembalian")],
        author: "ai",
        body: ESCALATION.message,
      },
    ]);
  });

  it("names an imported Knowledge document among its sources", async () => {
    const seeded = await seedConversation([
      customerAsked("Berapa lama garansi sofa?"),
    ]);

    const [imported] = await db
      .insert(knowledgeDocumentsTable)
      .values({
        businessId: seeded.business.id,
        title: "Garansi",
        body: "## Sofa\nSemua sofa bergaransi 2 tahun.",
        origin: "upload",
        fileName: "garansi.pdf",
      })
      .returning();

    await run(
      seeded.conversation.id,
      modelAnswering({
        ...REPLY,
        message: "Sofa bergaransi 2 tahun.",
        sources: [{ ref: "D2", section: "Sofa" }],
      })
    );

    const [sent] = await sentBy(seeded.conversation.id);

    expect(sent?.sources).toStrictEqual([
      {
        kind: "knowledge_document",
        knowledgeDocumentId: imported.id,
        title: "Garansi",
        section: "Sofa",
      },
    ]);
  });

  it("answers from a Q&A entry and names it among its sources", async () => {
    const seeded = await seedConversation([
      customerAsked("Bisa bayar pakai QRIS?"),
    ]);

    const [entry] = await db
      .insert(qaEntriesTable)
      .values({
        businessId: seeded.business.id,
        question: "Bisa bayar pakai QRIS?",
        answer: "Bisa, semua pesanan bisa dibayar dengan QRIS.",
      })
      .returning();

    await run(
      seeded.conversation.id,
      modelAnswering({
        ...REPLY,
        message: "Bisa, pesanan bisa dibayar dengan QRIS.",
        sources: [{ ref: "Q1", section: null }],
      })
    );

    await expect(sentBy(seeded.conversation.id)).resolves.toStrictEqual([
      {
        sources: [
          {
            kind: "qa_entry",
            qaEntryId: entry.id,
            question: "Bisa bayar pakai QRIS?",
          },
        ],
        author: "ai",
        body: "Bisa, pesanan bisa dibayar dengan QRIS.",
      },
    ]);
  });

  it("drops sources that name no Knowledge document and sections that aren't headings", async () => {
    const seeded = await seedConversation([
      customerAsked("Kapan pesanan saya dikirim?"),
    ]);

    await run(
      seeded.conversation.id,
      modelAnswering({
        ...REPLY,
        sources: [
          { ref: "D7", section: "Pengiriman" },
          { ref: "d1", section: "## pengiriman" },
          { ref: "D1", section: "Garansi" },
          { ref: "D1", section: "Pengiriman" },
        ],
      })
    );

    const [sent] = await sentBy(seeded.conversation.id);

    expect(sent?.sources).toStrictEqual([
      {
        kind: "knowledge_document",
        knowledgeDocumentId: seeded.knowledgeDocument.id,
        title: "Kebijakan toko",
        section: "Pengiriman",
      },
      {
        kind: "knowledge_document",
        knowledgeDocumentId: seeded.knowledgeDocument.id,
        title: "Kebijakan toko",
        section: null,
      },
    ]);
  });

  it("waits until the Conversation has been quiet for 3 seconds", async () => {
    const { conversation } = await seedConversation([
      customerAsked("Halo?", new Date()),
    ]);

    const model = modelAnswering(REPLY);

    await expect(run(conversation.id, model)).resolves.toBe("not_due");
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it.each(TICKET_STATUSES)(
    "stays silent in an escalated Conversation whose Ticket is %s, for Customer Messages during and after the Ticket",
    async (status) => {
      const { business, conversation } = await seedConversation([
        customerAsked("Blender saya rusak, saya mau refund.", SECONDS_AGO(40)),
      ]);

      const model = modelAnswering(ESCALATION);

      await expect(run(conversation.id, model)).resolves.toBe("escalated");

      await db.insert(messagesTable).values([
        {
          businessId: business.id,
          conversationId: conversation.id,
          author: "customer",
          body: "Nomor pesanan saya 1234.",
          createdAt: SECONDS_AGO(30),
        },
        {
          businessId: business.id,
          conversationId: conversation.id,
          author: "operator",
          body: "Refund sudah kami proses.",
          createdAt: SECONDS_AGO(20),
        },
      ]);

      await db
        .update(ticketsTable)
        .set({ status })
        .where(eq(ticketsTable.conversationId, conversation.id));

      await db.insert(messagesTable).values({
        businessId: business.id,
        conversationId: conversation.id,
        author: "customer",
        body: "Terima kasih!",
        createdAt: SECONDS_AGO(10),
      });

      await expect(run(conversation.id, model)).resolves.toBe("not_due");
      expect(model.doGenerateCalls).toHaveLength(1);
    }
  );

  it("answers the Customer's next Conversation after a Ticket is Closed, without the old Conversation's Messages", async () => {
    const { business, customer, conversation } = await seedConversation([
      customerAsked("Blender saya rusak, saya mau refund.", SECONDS_AGO(40)),
    ]);

    await run(conversation.id, modelAnswering(ESCALATION));

    await db
      .update(ticketsTable)
      .set({ status: "closed", closedAt: SECONDS_AGO(30) })
      .where(eq(ticketsTable.conversationId, conversation.id));
    await db
      .update(conversationsTable)
      .set({
        status: "closed",
        outcome: "escalated",
        closedAt: SECONDS_AGO(30),
      })
      .where(eq(conversationsTable.id, conversation.id));

    const [next] = await db
      .insert(conversationsTable)
      .values({
        businessId: business.id,
        customerId: customer.id,
        channel: "telegram",
        externalChatId: conversation.externalChatId,
      })
      .returning();

    await db.insert(messagesTable).values({
      businessId: business.id,
      conversationId: next.id,
      author: "customer",
      body: "Kapan pesanan saya dikirim?",
      createdAt: SECONDS_AGO(10),
    });

    const model = modelAnswering(REPLY);

    await expect(run(next.id, model)).resolves.toBe("replied");
    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).not.toContain(
      "Blender"
    );
  });

  it("sends the rules and knowledge as one cached prefix that stays the same from run to run", async () => {
    const { conversation } = await seedConversation([
      customerAsked("Kapan pesanan saya dikirim?", SECONDS_AGO(12)),
    ]);

    const model = modelAnswering(REPLY);

    await expect(run(conversation.id, model)).resolves.toBe("replied");

    await db.insert(messagesTable).values({
      businessId: conversation.businessId,
      conversationId: conversation.id,
      author: "customer",
      body: "Bisa dikirim hari ini?",
      createdAt: SECONDS_AGO(5),
    });

    await expect(run(conversation.id, model)).resolves.toBe("replied");

    const [first = [], second = []] = model.doGenerateCalls.map(
      ({ prompt }) => prompt
    );

    expect(JSON.stringify(first[0])).toContain(
      "Pesanan dikirim dalam 2 hari kerja."
    );
    expect(second[0]).toStrictEqual(first[0]);
    expect(
      second.flatMap(({ role, providerOptions }) =>
        providerOptions === undefined ? [] : [[role, providerOptions]]
      )
    ).toStrictEqual([
      ["system", { openrouter: { cacheControl: { type: "ephemeral" } } }],
    ]);
  });

  it("answers a burst of Customer Messages in one run, and runs again only for a newer one", async () => {
    const { conversation } = await seedConversation([
      customerAsked("Halo", SECONDS_AGO(12)),
      customerAsked("Kapan pesanan saya dikirim?", SECONDS_AGO(11)),
    ]);

    const model = modelAnswering(REPLY);

    await expect(run(conversation.id, model)).resolves.toBe("replied");
    await expect(run(conversation.id, model)).resolves.toBe("not_due");
    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain("Halo");

    await db.insert(messagesTable).values({
      businessId: conversation.businessId,
      conversationId: conversation.id,
      author: "customer",
      body: "Terima kasih!",
      createdAt: SECONDS_AGO(5),
    });

    await expect(run(conversation.id, model)).resolves.toBe("replied");
    expect(model.doGenerateCalls).toHaveLength(2);
  });

  it("retries a failed run and tells the Customer once that the answer will take a moment", async () => {
    const { business, conversation } = await seedConversation([
      customerAsked("Kapan toko buka?"),
    ]);

    const model = failingModel();

    await expect(run(conversation.id, model)).resolves.toBe("retrying");
    await expect(runsOf(conversation.id)).resolves.toMatchObject([
      {
        status: "pending",
        attempts: 1,
        model: "fake/broken",
        error: "ModelCallFailed: provider is down",
      },
    ]);
    await expect(run(conversation.id, model)).resolves.toBe("retrying");

    const commands = await commandsOf(business.id);

    expect(commands.map(({ command }) => command)).toStrictEqual([
      {
        kind: "send_message",
        chatId: conversation.externalChatId,
        text: DEFAULT_DELAY_NOTICE,
      },
    ]);
  });

  it("records what a failed attempt cost, and adds every attempt's cost to the run", async () => {
    const { conversation } = await seedConversation([
      customerAsked("Kapan pesanan saya dikirim?"),
    ]);

    const model = modelAnsweringInvalidly();

    await expect(run(conversation.id, model)).resolves.toBe("retrying");
    await expect(runsOf(conversation.id)).resolves.toMatchObject([
      {
        status: "pending",
        attempts: 1,
        model: "fake/decider",
        ...FAKE_USAGE,
        costUsd: FAKE_COST_USD,
        error: "InvalidDecision: Ended without a valid send-decision call",
      },
    ]);

    await expect(run(conversation.id, model)).resolves.toBe("retrying");
    await expect(runsOf(conversation.id)).resolves.toMatchObject([
      {
        attempts: 2,
        inputTokens: FAKE_USAGE.inputTokens * 2,
        outputTokens: FAKE_USAGE.outputTokens * 2,
        reasoningTokens: FAKE_USAGE.reasoningTokens * 2,
        cacheReadTokens: FAKE_USAGE.cacheReadTokens * 2,
        cacheWriteTokens: FAKE_USAGE.cacheWriteTokens * 2,
        costUsd: FAKE_COST_USD * 2,
      },
    ]);
    expect(events).toMatchObject([
      {
        agentRun: { attempt: 1, outcome: "retrying", costUsd: FAKE_COST_USD },
        ai: { costUsd: FAKE_COST_USD },
      },
      {
        agentRun: { attempt: 2, outcome: "retrying", costUsd: FAKE_COST_USD },
        ai: { costUsd: FAKE_COST_USD },
      },
    ]);
  });

  it("records no cost for an attempt the timeout aborted, and says it was aborted", async () => {
    const { conversation } = await seedConversation([
      customerAsked("Kapan pesanan saya dikirim?"),
    ]);

    await expect(
      run(conversation.id, hangingModel(), new AbortController().signal, {
        ...settings,
        runTimeoutMs: 50,
      })
    ).resolves.toBe("retrying");
    await expect(runsOf(conversation.id)).resolves.toMatchObject([
      {
        status: "pending",
        attempts: 1,
        model: "fake/slow",
        inputTokens: null,
        outputTokens: null,
        reasoningTokens: null,
        cacheReadTokens: null,
        cacheWriteTokens: null,
        costUsd: null,
        error: "RunTimedOut: Aborted after 50 ms without a decision",
      },
    ]);
    expect(events[0]).toMatchObject({
      agentRun: { outcome: "retrying", error: "RunTimedOut" },
    });
    expect(events[0].agentRun).not.toHaveProperty("costUsd");
  });

  it("sends the Business's own texts when the AI fails", async () => {
    const customerTexts = {
      delayNotice: "Sorry, the answer needs a little more time.",
      aiUnavailableHandover: "A person from our team will answer you here.",
    };

    const { business, conversation } = await seedConversation(
      [customerAsked("When do you open?")],
      customerTexts
    );

    const model = failingModel();

    await run(conversation.id, model);
    await run(conversation.id, model);

    await expect(run(conversation.id, model)).resolves.toBe("gave_up");

    const commands = await commandsOf(business.id);

    expect(
      commands
        .map(({ command }) => command)
        .filter((command) => command.kind === "send_message")
        .map((command) => command.text)
    ).toStrictEqual([
      customerTexts.delayNotice,
      customerTexts.aiUnavailableHandover,
    ]);
  });

  it("escalates as AI unavailable after 3 failed attempts, with the Customer's latest Messages", async () => {
    const { business, conversation } = await seedConversation([
      customerAsked("Kapan toko buka?", SECONDS_AGO(11)),
      customerAsked("Halo?", SECONDS_AGO(10)),
    ]);

    const model = failingModel();

    await run(conversation.id, model);
    await run(conversation.id, model);

    await expect(run(conversation.id, model)).resolves.toBe("gave_up");

    const [ticket] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.conversationId, conversation.id));

    expect({
      category: ticket.escalationCategory,
      events: await eventsAbout(ticket.id),
      summary: ticket.handoffSummary,
    }).toStrictEqual({
      category: "ai_unavailable",
      events: [
        {
          type: "ticket.opened",
          data: {
            reason: "escalation",
            urgency: "normal",
            category: "ai_unavailable",
          },
        },
      ],
      summary: {
        customerWants: "Kapan toko buka?\nHalo?",
        aiChecked: [],
        escalationReason: "AI unavailable",
        suggestedNextSteps: [],
        urgencyReason: "",
        toolCalls: [],
      },
    });
    await expect(runsOf(conversation.id)).resolves.toMatchObject([
      { status: "failed", attempts: 3, decision: null },
    ]);
    await expect(sentBy(conversation.id)).resolves.toStrictEqual([
      { sources: [], author: "ai", body: DEFAULT_AI_UNAVAILABLE_HANDOVER },
    ]);

    const commands = await commandsOf(business.id);

    expect(commands.map(({ command }) => command.kind)).toStrictEqual([
      "send_message",
      "open_ticket",
      "send_message",
    ]);
  });

  it("posts the Customer Messages sent while the AI was escalating to the new Ticket", async () => {
    const seeded = await seedConversation([
      customerAsked("Blender saya rusak, saya mau refund."),
    ]);

    const { business, conversation } = seeded;

    const model = modelAnsweringAfter(
      ESCALATION,
      customerSendsDuringRun(seeded, "late-1", "Nomor pesanan saya 123.")
    );

    await expect(run(conversation.id, model)).resolves.toBe("escalated");

    const [ticket] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.conversationId, conversation.id));

    const commands = await commandsOf(business.id);

    expect(commands.map(({ command }) => command.kind)).toStrictEqual([
      "open_ticket",
      "post_to_ticket",
      "send_message",
    ]);
    expect(commands[1]).toStrictEqual({
      channel: "discord",
      command: {
        kind: "post_to_ticket",
        ticketId: ticket.id,
        author: "customer",
        authorName: "Rina",
        text: "Nomor pesanan saya 123.",
      },
    });
  });

  it("posts the Messages sent during the last failed attempt to the Ticket, not to its Handoff summary", async () => {
    const seeded = await seedConversation([customerAsked("Kapan toko buka?")]);
    const { business, conversation } = seeded;

    await run(conversation.id, failingModel());
    await run(conversation.id, failingModel());

    await expect(
      run(
        conversation.id,
        failingModelAfter(customerSendsDuringRun(seeded, "late-1", "Halo?"))
      )
    ).resolves.toBe("gave_up");

    const [ticket] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.conversationId, conversation.id));

    expect(ticket.handoffSummary.customerWants).toBe("Kapan toko buka?");
    await expect(commandsOf(business.id)).resolves.toContainEqual({
      channel: "discord",
      command: {
        kind: "post_to_ticket",
        ticketId: ticket.id,
        author: "customer",
        authorName: "Rina",
        text: "Halo?",
      },
    });
  });

  it("leaves no partial writes when shutdown interrupts a run", async () => {
    const { business, conversation } = await seedConversation([
      customerAsked("Halo?"),
    ]);

    const shutdown = new AbortController();
    const running = run(conversation.id, hangingModel(), shutdown.signal);

    setTimeout(() => {
      shutdown.abort();
    }, 50);

    await expect(running).resolves.toBe("interrupted");
    await expect(commandsOf(business.id)).resolves.toStrictEqual([]);
    await expect(runsOf(conversation.id)).resolves.toMatchObject([
      { status: "running", attempts: 1 },
    ]);
  });

  it("logs one wide event per run without message bodies or AI output", async () => {
    const { conversation } = await seedConversation([
      customerAsked("Kapan pesanan saya dikirim?"),
    ]);

    await run(conversation.id, modelAnswering(REPLY));

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "agent_run",
      conversation: { id: conversation.id },
      agentRun: {
        attempt: 1,
        decision: "reply",
        outcome: "replied",
        sources: 1,
      },
      ai: { inputTokens: 812, outputTokens: 64, costUsd: FAKE_COST_USD },
    });
    expect(JSON.stringify(events[0])).not.toContain("dikirim");
  });
});
