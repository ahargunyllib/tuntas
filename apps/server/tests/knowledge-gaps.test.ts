import { ORPCError } from "@orpc/client";
import {
  businessesTable,
  conversationsTable,
  customersTable,
  knowledgeGapRunsTable,
  messagesTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId, SelectBusiness, SelectTicket } from "@tuntas/db";
import { MockLanguageModelV4 } from "ai/test";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import type { ModelGroup } from "../src/modules/knowledge-gaps/policy.ts";
import { findKnowledgeGaps } from "../src/modules/knowledge-gaps/service.ts";
import { failingModel, generated } from "./fake-model.ts";
import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const DAY_MS = 24 * 60 * 60 * 1000;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

const modelGrouping = (groups: ModelGroup[]) =>
  new MockLanguageModelV4({
    modelId: "fake/grouper",
    doGenerate: generated(JSON.stringify({ groups })),
  });

const SHIPPING_TO_BALI: Omit<ModelGroup, "tickets"> = {
  question: "Bisa kirim ke Bali?",
  customersWanted: "Customers want to know if orders ship to Bali.",
};

const createBusiness = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Rumah Rapi" })
    .returning();

  return business;
};

const ticketNumbers = new Map<BusinessId, number>();

interface EscalationInput {
  customerWants: string;
  category?: SelectTicket["escalationCategory"];
  openedAt?: Date;
}

const escalate = async (
  business: SelectBusiness,
  {
    customerWants,
    category = "missing_knowledge",
    openedAt = daysAgo(1),
  }: EscalationInput
) => {
  const number = (ticketNumbers.get(business.id) ?? 1000) + 1;
  ticketNumbers.set(business.id, number);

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

  const [ticket] = await db
    .insert(ticketsTable)
    .values({
      businessId: business.id,
      conversationId: conversation.id,
      number,
      escalationCategory: category,
      createdAt: openedAt,
      handoffSummary: {
        customerWants,
        aiChecked: [],
        escalationReason: "The knowledge doesn't say",
        suggestedNextSteps: [],
        urgencyReason: "",
        toolCalls: [],
      },
    })
    .returning();

  return ticket;
};

const operatorReplied = async (
  ticket: SelectTicket,
  body: string,
  at: Date
) => {
  await db.insert(messagesTable).values({
    businessId: ticket.businessId,
    conversationId: ticket.conversationId,
    author: "operator",
    body,
    createdAt: at,
  });
};

const find = async (business: SelectBusiness, model: MockLanguageModelV4) =>
  await findKnowledgeGaps(
    { db, model, timeoutMs: 5000 },
    business,
    new AbortController().signal
  );

const promptOf = (model: MockLanguageModelV4) =>
  JSON.stringify(model.doGenerateCalls[0]?.prompt);

const twoAboutBali = async (business: SelectBusiness) => [
  await escalate(business, { customerWants: "Ongkir ke Bali berapa?" }),
  await escalate(business, { customerWants: "Bisa kirim ke Denpasar?" }),
];

describe("knowledge gap suggestions", () => {
  afterAll(async () => {
    await close();
  });

  it("groups only this Business's missing-knowledge Tickets from the last 30 days", async () => {
    const business = await createBusiness();
    const other = await createBusiness();

    await twoAboutBali(business);
    await escalate(business, {
      customerWants: "Refund pesanan saya",
      category: "needs_action",
    });
    await escalate(business, {
      customerWants: "Ada promo Lebaran?",
      openedAt: daysAgo(31),
    });
    await escalate(other, { customerWants: "Jam buka toko?" });

    const model = modelGrouping([]);

    await expect(find(business, model)).resolves.toMatchObject({
      value: { outcome: "grouped", tickets: 2, suggestionsRaised: 0 },
    });
    expect(promptOf(model)).toContain("Ongkir ke Bali berapa?");
    expect(promptOf(model)).toContain("Bisa kirim ke Denpasar?");
    expect(promptOf(model)).not.toMatch(/Refund|Lebaran|Jam buka/u);
  });

  it("suggests a Q&A entry for two or more Tickets, with how Operators answered them", async () => {
    const business = await createBusiness();
    const [first, second] = await twoAboutBali(business);
    await escalate(business, { customerWants: "Bisa bayar pakai PayLater?" });

    await operatorReplied(first, "Sebelum Ticket dibuka", daysAgo(2));
    await operatorReplied(first, "Bisa, ongkirnya Rp45.000.", new Date());

    await find(
      business,
      modelGrouping([
        { ...SHIPPING_TO_BALI, tickets: ["T1", "t2", "T9"] },
        { question: "PayLater?", customersWanted: "PayLater", tickets: ["T3"] },
      ])
    );

    const client = await consoleClientFor(business.id);
    const gaps = await client.console.knowledgeGaps.list();

    expect(gaps.run).toMatchObject({ status: "succeeded" });
    expect(gaps.suggestions).toMatchObject([
      {
        question: SHIPPING_TO_BALI.question,
        customersWanted: SHIPPING_TO_BALI.customersWanted,
        tickets: [
          { ticketNumber: `TCK-${first.number}` },
          { ticketNumber: `TCK-${second.number}` },
        ],
        operatorReplies: [
          {
            ticketNumber: `TCK-${first.number}`,
            body: "Bisa, ongkirnya Rp45.000.",
          },
        ],
      },
    ]);
  });

  it("doesn't call the model again until a new Ticket comes in", async () => {
    const business = await createBusiness();
    await twoAboutBali(business);

    await find(business, modelGrouping([]));

    const unused = modelGrouping([]);

    await expect(find(business, unused)).resolves.toMatchObject({
      value: { outcome: "nothing_new" },
    });
    expect(unused.doGenerateCalls).toHaveLength(0);

    await escalate(business, {
      customerWants: "Kirim ke Lombok bisa?",
      openedAt: new Date(),
    });

    await expect(find(business, unused)).resolves.toMatchObject({
      value: { outcome: "grouped", tickets: 3 },
    });
  });

  it("keeps a dismissed suggestion away until a new Ticket joins it", async () => {
    const business = await createBusiness();
    await twoAboutBali(business);
    const client = await consoleClientFor(business.id);

    await find(
      business,
      modelGrouping([{ ...SHIPPING_TO_BALI, tickets: ["T1", "T2"] }])
    );

    const {
      suggestions: [suggestion],
    } = await client.console.knowledgeGaps.list();

    await client.console.knowledgeGaps.dismiss({
      knowledgeGapSuggestionId: suggestion.knowledgeGapSuggestionId,
    });

    await escalate(business, {
      customerWants: "Bayar di tempat bisa?",
      openedAt: new Date(),
    });
    await find(
      business,
      modelGrouping([{ ...SHIPPING_TO_BALI, tickets: ["T1", "T2"] }])
    );

    await expect(client.console.knowledgeGaps.list()).resolves.toMatchObject({
      suggestions: [],
    });

    await escalate(business, {
      customerWants: "Ongkir ke Ubud?",
      openedAt: new Date(),
    });
    await find(
      business,
      modelGrouping([{ ...SHIPPING_TO_BALI, tickets: ["T1", "T2", "T4"] }])
    );

    const { suggestions } = await client.console.knowledgeGaps.list();

    expect(suggestions.map(({ tickets }) => tickets.length)).toStrictEqual([3]);
  });

  it("turns a suggestion into a Q&A entry once and closes it", async () => {
    const business = await createBusiness();
    await twoAboutBali(business);
    const client = await consoleClientFor(business.id);

    await find(
      business,
      modelGrouping([{ ...SHIPPING_TO_BALI, tickets: ["T1", "T2"] }])
    );

    const {
      suggestions: [suggestion],
    } = await client.console.knowledgeGaps.list();

    const answer = {
      question: suggestion.question,
      answer: "Bisa, ongkir ke Bali Rp45.000.",
      knowledgeGapSuggestionId: suggestion.knowledgeGapSuggestionId,
    };

    await client.console.qaEntries.create(answer);

    await expect(client.console.qaEntries.create(answer)).rejects.toMatchObject(
      {
        code: "KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND",
      }
    );
    await expect(client.console.knowledgeGaps.list()).resolves.toMatchObject({
      suggestions: [],
    });
    await expect(client.console.knowledge.list()).resolves.toMatchObject({
      qaEntries: [{ question: suggestion.question }],
    });
  });

  it("records a failed grouping, and refuses a second one while the first is running", async () => {
    const business = await createBusiness();
    await twoAboutBali(business);

    await expect(find(business, failingModel())).resolves.toMatchObject({
      error: { _tag: "ModelCallFailed" },
    });

    await db
      .insert(knowledgeGapRunsTable)
      .values({ businessId: business.id, tickets: 2 });

    await expect(find(business, modelGrouping([]))).resolves.toMatchObject({
      error: { _tag: "KnowledgeGapsRunning" },
    });
    await expect(
      db.query.knowledgeGapRunsTable.findMany({
        columns: { status: true, error: true },
        where: { businessId: business.id },
        orderBy: { startedAt: "asc" },
      })
    ).resolves.toMatchObject([
      { status: "failed", error: "ModelCallFailed: provider is down" },
      { status: "running" },
    ]);
  });

  it("tells the console when there is no model to group with", async () => {
    const business = await createBusiness();
    const client = await consoleClientFor(business.id);

    await expect(client.console.knowledgeGaps.find()).rejects.toBeInstanceOf(
      ORPCError
    );
    await expect(client.console.knowledgeGaps.find()).rejects.toMatchObject({
      code: "AI_UNAVAILABLE",
    });
  });

  it("finds suggestions through the console with a model", async () => {
    const business = await createBusiness();
    await twoAboutBali(business);

    const client = await consoleClientFor(
      business.id,
      modelGrouping([{ ...SHIPPING_TO_BALI, tickets: ["T1", "T2"] }])
    );

    await expect(client.console.knowledgeGaps.find()).resolves.toStrictEqual({
      outcome: "grouped",
    });
    await expect(client.console.knowledgeGaps.find()).resolves.toStrictEqual({
      outcome: "nothing_new",
    });
    await expect(client.console.knowledgeGaps.list()).resolves.toMatchObject({
      suggestions: [{ question: SHIPPING_TO_BALI.question }],
    });
  });
});
