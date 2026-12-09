import {
  agentRunsTable,
  businessesTable,
  conversationsTable,
  customersTable,
  internalNotesTable,
  knowledgeDocumentsTable,
  messagesTable,
  operatorsTable,
  ticketsTable,
} from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  KnowledgeDocumentId,
  SelectBusiness,
  TicketId,
} from "@tuntas/db";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Executor } from "../../shared/database.ts";
import { QUEUED_TICKET_STATUSES } from "./policy.ts";

export const findKnowledgeDocument = async (
  db: Executor,
  businessId: BusinessId
) =>
  await db.query.knowledgeDocumentsTable.findFirst({
    where: { businessId },
    orderBy: { createdAt: "asc", id: "asc" },
  });

export const updateKnowledgeBody = async (
  db: Executor,
  documentId: KnowledgeDocumentId,
  body: string
) => {
  const [document] = await db
    .update(knowledgeDocumentsTable)
    .set({ body })
    .where(eq(knowledgeDocumentsTable.id, documentId))
    .returning();

  return document;
};

export const updateCustomerTexts = async (
  db: Executor,
  businessId: BusinessId,
  texts: Pick<SelectBusiness, "delayNotice" | "aiUnavailableHandover">
) => {
  const [business] = await db
    .update(businessesTable)
    .set(texts)
    .where(eq(businessesTable.id, businessId))
    .returning();

  return business;
};

export const insertKnowledgeDocument = async (
  db: Executor,
  businessId: BusinessId,
  title: string,
  body: string
) => {
  const [document] = await db
    .insert(knowledgeDocumentsTable)
    .values({ businessId, title, body })
    .returning();

  return document;
};

const latestTicketNumber = sql<number | null>`(
  select ${ticketsTable.number} from ${ticketsTable}
  where ${ticketsTable.conversationId} = ${conversationsTable.id}
  order by ${ticketsTable.createdAt} desc, ${ticketsTable.number} desc
  limit 1
)`;

const messageCount = sql<number>`(
  select count(*) from ${messagesTable}
  where ${messagesTable.conversationId} = ${conversationsTable.id}
)`.mapWith(Number);

const summaryColumns = {
  conversationId: conversationsTable.id,
  customerName: customersTable.displayName,
  channel: conversationsTable.channel,
  outcome: conversationsTable.outcome,
  messageCount,
  startedAt: conversationsTable.createdAt,
  lastMessageAt: conversationsTable.lastMessageAt,
  ticketNumber: latestTicketNumber,
};

export type ConversationSummaryRow = Awaited<
  ReturnType<typeof listConversationSummaries>
>[number];

export interface ConversationCursor {
  lastMessageAt: Date;
  conversationId: ConversationId;
}

const before = (cursor: ConversationCursor | null) =>
  cursor === null
    ? undefined
    : sql`(${conversationsTable.lastMessageAt}, ${conversationsTable.id}) < (${cursor.lastMessageAt}, ${cursor.conversationId})`;

export const listConversationSummaries = async (
  db: Executor,
  businessId: BusinessId,
  cursor: ConversationCursor | null,
  limit: number
) =>
  await db
    .select(summaryColumns)
    .from(conversationsTable)
    .innerJoin(
      customersTable,
      eq(customersTable.id, conversationsTable.customerId)
    )
    .where(and(eq(conversationsTable.businessId, businessId), before(cursor)))
    .orderBy(
      desc(conversationsTable.lastMessageAt),
      desc(conversationsTable.id)
    )
    .limit(limit);

export const findConversationSummary = async (
  db: Executor,
  businessId: BusinessId,
  conversationId: ConversationId
) => {
  const [summary] = await db
    .select(summaryColumns)
    .from(conversationsTable)
    .innerJoin(
      customersTable,
      eq(customersTable.id, conversationsTable.customerId)
    )
    .where(
      and(
        eq(conversationsTable.businessId, businessId),
        eq(conversationsTable.id, conversationId)
      )
    );

  return summary;
};

export type MessageRow = Awaited<ReturnType<typeof listMessages>>[number];

export const listMessages = async (
  db: Executor,
  conversationId: ConversationId
) =>
  await db
    .select({
      messageId: messagesTable.id,
      author: messagesTable.author,
      body: messagesTable.body,
      sentAt: messagesTable.createdAt,
      operatorName: operatorsTable.displayName,
      decision: agentRunsTable.decision,
      sources: agentRunsTable.sources,
    })
    .from(messagesTable)
    .leftJoin(operatorsTable, eq(operatorsTable.id, messagesTable.operatorId))
    .leftJoin(agentRunsTable, eq(agentRunsTable.messageId, messagesTable.id))
    .where(eq(messagesTable.conversationId, conversationId))
    .orderBy(asc(messagesTable.createdAt), asc(messagesTable.id));

const urgencyRank = sql`case ${ticketsTable.urgency}
  when 'high' then 0
  when 'normal' then 1
  else 2
end`;

const ticketColumns = {
  ticketId: ticketsTable.id,
  number: ticketsTable.number,
  status: ticketsTable.status,
  urgency: ticketsTable.urgency,
  ownerName: operatorsTable.displayName,
  customerName: customersTable.displayName,
  openedAt: ticketsTable.createdAt,
  conversationId: ticketsTable.conversationId,
};

const previousTickets = alias(ticketsTable, "previous_tickets");

const selectTickets = (db: Executor) =>
  db
    .select({
      ...ticketColumns,
      handoffSummary: ticketsTable.handoffSummary,
      previousNumber: previousTickets.number,
    })
    .from(ticketsTable)
    .innerJoin(
      conversationsTable,
      eq(conversationsTable.id, ticketsTable.conversationId)
    )
    .innerJoin(
      customersTable,
      eq(customersTable.id, conversationsTable.customerId)
    )
    .leftJoin(operatorsTable, eq(operatorsTable.id, ticketsTable.ownerId))
    .leftJoin(
      previousTickets,
      eq(previousTickets.id, ticketsTable.previousTicketId)
    );

export type TicketRow = NonNullable<Awaited<ReturnType<typeof findTicket>>>;

export const listQueuedTickets = async (db: Executor, businessId: BusinessId) =>
  await selectTickets(db)
    .where(
      and(
        eq(ticketsTable.businessId, businessId),
        inArray(ticketsTable.status, QUEUED_TICKET_STATUSES)
      )
    )
    .orderBy(
      urgencyRank,
      asc(ticketsTable.createdAt),
      asc(ticketsTable.number)
    );

export const findTicket = async (
  db: Executor,
  businessId: BusinessId,
  number: number
) => {
  const [ticket] = await selectTickets(db).where(
    and(
      eq(ticketsTable.businessId, businessId),
      eq(ticketsTable.number, number)
    )
  );

  return ticket;
};

export const listInternalNotes = async (db: Executor, ticketId: TicketId) =>
  await db
    .select({
      internalNoteId: internalNotesTable.id,
      operatorName: operatorsTable.displayName,
      body: internalNotesTable.body,
      writtenAt: internalNotesTable.createdAt,
    })
    .from(internalNotesTable)
    .innerJoin(
      operatorsTable,
      eq(operatorsTable.id, internalNotesTable.operatorId)
    )
    .where(eq(internalNotesTable.ticketId, ticketId))
    .orderBy(asc(internalNotesTable.createdAt), asc(internalNotesTable.id));

export type InternalNoteRow = Awaited<
  ReturnType<typeof listInternalNotes>
>[number];
