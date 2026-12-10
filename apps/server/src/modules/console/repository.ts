import {
  agentRunsTable,
  aiReplyRatingsTable,
  approvalsTable,
  businessesTable,
  conversationsTable,
  customersTable,
  internalNotesTable,
  messagesTable,
  operatorsTable,
  ticketsTable,
} from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  SelectBusiness,
  SelectConversation,
  TicketId,
} from "@tuntas/db";
import { and, asc, desc, eq, exists, ilike, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Executor } from "../../shared/database.ts";
import { QUEUED_TICKET_STATUSES } from "./policy.ts";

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

export interface ConversationFilter {
  outcome: SelectConversation["outcome"];
  customerName: string | null;
}

const LIKE_WILDCARD = /[\\%_]/gu;

const containingLiterally = (text: string) =>
  `%${text.replaceAll(LIKE_WILDCARD, (wildcard) => `\\${wildcard}`)}%`;

const matching = ({ outcome, customerName }: ConversationFilter) =>
  and(
    outcome === null ? undefined : eq(conversationsTable.outcome, outcome),
    customerName === null
      ? undefined
      : ilike(customersTable.displayName, containingLiterally(customerName))
  );

export const listConversationSummaries = async (
  db: Executor,
  businessId: BusinessId,
  filter: ConversationFilter,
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
    .where(
      and(
        eq(conversationsTable.businessId, businessId),
        matching(filter),
        before(cursor)
      )
    )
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
      rating: aiReplyRatingsTable.rating,
      correction: aiReplyRatingsTable.correction,
      ratedAt: aiReplyRatingsTable.updatedAt,
    })
    .from(messagesTable)
    .leftJoin(operatorsTable, eq(operatorsTable.id, messagesTable.operatorId))
    .leftJoin(agentRunsTable, eq(agentRunsTable.messageId, messagesTable.id))
    .leftJoin(
      aiReplyRatingsTable,
      eq(aiReplyRatingsTable.messageId, messagesTable.id)
    )
    .where(eq(messagesTable.conversationId, conversationId))
    .orderBy(asc(messagesTable.createdAt), asc(messagesTable.id));

const urgencyRank = sql`case ${ticketsTable.urgency}
  when 'high' then 0
  when 'normal' then 1
  else 2
end`;

const previousTickets = alias(ticketsTable, "previous_tickets");

const selectTickets = (db: Executor) =>
  db
    .select({
      ticketId: ticketsTable.id,
      number: ticketsTable.number,
      status: ticketsTable.status,
      urgency: ticketsTable.urgency,
      ownerName: operatorsTable.displayName,
      customerName: customersTable.displayName,
      escalationCategory: ticketsTable.escalationCategory,
      approvalPending: exists(
        db
          .select({ id: approvalsTable.id })
          .from(approvalsTable)
          .where(
            and(
              eq(approvalsTable.ticketId, ticketsTable.id),
              eq(approvalsTable.status, "pending")
            )
          )
      ).mapWith(Boolean),
      openedAt: ticketsTable.createdAt,
      queuedAt: ticketsTable.queuedAt,
      conversationId: ticketsTable.conversationId,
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
