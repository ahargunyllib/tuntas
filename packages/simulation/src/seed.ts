import {
  businessesTable,
  conversationsTable,
  customersTable,
  knowledgeDocumentsTable,
  messagesTable,
  operatorsTable,
  parseId,
  qaEntriesTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId, DB, OperatorId } from "@tuntas/db";
import { sql } from "drizzle-orm";

import type { SeededEscalation } from "./schema.ts";
import { SIMULATED_BUSINESSES } from "./simulated-businesses.ts";

type Transaction = Parameters<Parameters<DB["transaction"]>[0]>[0];

const MINUTE_MS = 60 * 1000;

const DAY_MS = 24 * 60 * MINUTE_MS;

const escalationRows = (
  businessId: BusinessId,
  operatorId: OperatorId,
  escalation: SeededEscalation,
  now: Date
) => {
  const name = escalation.id.slice("tkt_".length);
  const openedAt = new Date(now.getTime() - escalation.daysAgo * DAY_MS);
  const askedAt = new Date(openedAt.getTime() - 2 * MINUTE_MS);
  const repliedAt = new Date(openedAt.getTime() + 30 * MINUTE_MS);
  const closedAt = new Date(openedAt.getTime() + 60 * MINUTE_MS);
  const customerId = parseId("customer", `cus_${name}`);
  const conversationId = parseId("conversation", `cnv_${name}`);

  return {
    customer: {
      id: customerId,
      businessId,
      channel: "telegram" as const,
      externalUserId: `sim-${name}`,
      displayName: escalation.customerName,
    },
    conversation: {
      id: conversationId,
      businessId,
      customerId,
      channel: "telegram" as const,
      externalChatId: `sim-${name}`,
      status: "closed" as const,
      outcome: "escalated" as const,
      lastMessageAt: repliedAt,
      closedAt,
      createdAt: askedAt,
    },
    messages: [
      {
        id: parseId("message", `msg_${name}Customer`),
        businessId,
        conversationId,
        author: "customer" as const,
        body: escalation.customerMessage,
        createdAt: askedAt,
      },
      {
        id: parseId("message", `msg_${name}Operator`),
        businessId,
        conversationId,
        author: "operator" as const,
        operatorId,
        body: escalation.operatorReply,
        createdAt: repliedAt,
      },
    ],
    ticket: {
      id: parseId("ticket", escalation.id),
      businessId,
      conversationId,
      number: escalation.number,
      status: "closed" as const,
      ownerId: operatorId,
      escalationCategory: escalation.category,
      handoffSummary: {
        customerWants: escalation.customerWants,
        aiChecked: [],
        escalationReason: escalation.escalationReason,
        suggestedNextSteps: [],
        urgencyReason: "Nothing urgent",
        toolCalls: [],
      },
      queuedAt: openedAt,
      claimedAt: openedAt,
      resolvedAt: closedAt,
      closedAt,
      createdAt: openedAt,
    },
  };
};

const seedEscalations = async (tx: Transaction, now: Date) => {
  const rows = SIMULATED_BUSINESSES.flatMap(({ id, operator, escalations }) =>
    escalations.map((escalation) =>
      escalationRows(id, operator.id, escalation, now)
    )
  );

  if (rows.length === 0) {
    return;
  }

  await tx
    .insert(customersTable)
    .values(rows.map(({ customer }) => customer))
    .onConflictDoUpdate({
      target: customersTable.id,
      set: { displayName: sql`excluded.display_name` },
    });

  await tx
    .insert(conversationsTable)
    .values(rows.map(({ conversation }) => conversation))
    .onConflictDoUpdate({
      target: conversationsTable.id,
      set: {
        lastMessageAt: sql`excluded.last_message_at`,
        closedAt: sql`excluded.closed_at`,
        createdAt: sql`excluded.created_at`,
      },
    });

  await tx
    .insert(messagesTable)
    .values(rows.flatMap(({ messages }) => messages))
    .onConflictDoUpdate({
      target: messagesTable.id,
      set: {
        operatorId: sql`excluded.operator_id`,
        body: sql`excluded.body`,
        createdAt: sql`excluded.created_at`,
      },
    });

  await tx
    .insert(ticketsTable)
    .values(rows.map(({ ticket }) => ticket))
    .onConflictDoUpdate({
      target: ticketsTable.id,
      set: {
        ownerId: sql`excluded.owner_id`,
        escalationCategory: sql`excluded.escalation_category`,
        handoffSummary: sql`excluded.handoff_summary`,
        queuedAt: sql`excluded.queued_at`,
        claimedAt: sql`excluded.claimed_at`,
        resolvedAt: sql`excluded.resolved_at`,
        closedAt: sql`excluded.closed_at`,
        createdAt: sql`excluded.created_at`,
      },
    });
};

export const seedSimulatedBusinesses = async (db: DB) =>
  await db.transaction(async (tx) => {
    await tx
      .insert(businessesTable)
      .values(SIMULATED_BUSINESSES.map(({ id, name }) => ({ id, name })))
      .onConflictDoUpdate({
        target: businessesTable.id,
        set: { name: sql`excluded.name` },
      });

    await tx
      .insert(operatorsTable)
      .values(
        SIMULATED_BUSINESSES.map(({ id, operator }) => ({
          id: operator.id,
          businessId: id,
          channel: "discord" as const,
          externalUserId: `sim-${operator.id}`,
          displayName: operator.displayName,
        }))
      )
      .onConflictDoUpdate({
        target: operatorsTable.id,
        set: { displayName: sql`excluded.display_name` },
      });

    await tx
      .insert(knowledgeDocumentsTable)
      .values(
        SIMULATED_BUSINESSES.map(({ id, knowledge }) => ({
          id: knowledge.id,
          businessId: id,
          title: knowledge.title,
          body: knowledge.body,
        }))
      )
      .onConflictDoUpdate({
        target: knowledgeDocumentsTable.id,
        set: { title: sql`excluded.title`, body: sql`excluded.body` },
      });

    const entries = SIMULATED_BUSINESSES.flatMap(({ id, qaEntries }) =>
      qaEntries.map((entry) => ({ ...entry, businessId: id }))
    );

    if (entries.length > 0) {
      await tx
        .insert(qaEntriesTable)
        .values(entries)
        .onConflictDoUpdate({
          target: qaEntriesTable.id,
          set: {
            question: sql`excluded.question`,
            answer: sql`excluded.answer`,
          },
        });
    }

    await seedEscalations(tx, new Date());

    return SIMULATED_BUSINESSES;
  });
