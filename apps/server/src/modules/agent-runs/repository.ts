import {
  agentRunsTable,
  businessesTable,
  conversationsTable,
  messagesTable,
  ticketsTable,
} from "@tuntas/db";
import type {
  AgentRunId,
  ConversationId,
  DB,
  ESCALATION_CATEGORIES,
  HandoffSummary,
  InsertAgentRun,
  SelectConversation,
  SelectMessage,
  TICKET_URGENCIES,
} from "@tuntas/db";
import { and, asc, desc, eq, gt, lte, max, sql } from "drizzle-orm";
import type { Column } from "drizzle-orm";

import type { Transaction } from "../../shared/database.ts";
import type { OutboxTarget } from "../outbox/relay.ts";
import { enqueueOutboxCommand } from "../outbox/service.ts";
import type { ModelUsage } from "./model.ts";

const isDue = (quietMs: number) => sql`
  ${conversationsTable.status} = 'open'
  and not exists (
    select 1 from ${ticketsTable}
    where ${ticketsTable.conversationId} = ${conversationsTable.id}
  )
  and not exists (
    select 1 from ${agentRunsTable}
    where ${agentRunsTable.conversationId} = ${conversationsTable.id}
      and (
        ${agentRunsTable.status} = 'running'
        or (${agentRunsTable.status} = 'pending' and ${agentRunsTable.nextAttemptAt} > now())
      )
  )
  and exists (
    select 1 from ${messagesTable}
    where ${messagesTable.conversationId} = ${conversationsTable.id}
      and ${messagesTable.author} = 'customer'
      and ${messagesTable.createdAt} > coalesce((
        select max(${agentRunsTable.answeredThrough}) from ${agentRunsTable}
        where ${agentRunsTable.conversationId} = ${conversationsTable.id}
          and ${agentRunsTable.status} in ('succeeded', 'failed')
      ), '-infinity')
  )
  and not exists (
    select 1 from ${messagesTable}
    where ${messagesTable.conversationId} = ${conversationsTable.id}
      and ${messagesTable.author} = 'customer'
      and ${messagesTable.createdAt} > now() - make_interval(secs => ${quietMs / 1000})
  )
`;

const lockDue = async (
  tx: Transaction,
  quietMs: number,
  conversationId: ConversationId | undefined
) => {
  const [conversation] = await tx
    .select()
    .from(conversationsTable)
    .where(
      conversationId === undefined
        ? isDue(quietMs)
        : and(eq(conversationsTable.id, conversationId), isDue(quietMs))
    )
    .orderBy(asc(conversationsTable.lastMessageAt))
    .limit(1)
    .for("update", { skipLocked: true });

  return conversation;
};

export const lockNextDueConversation = async (
  tx: Transaction,
  quietMs: number
) => await lockDue(tx, quietMs, undefined);

export const lockDueConversation = async (
  tx: Transaction,
  quietMs: number,
  conversationId: ConversationId
) => await lockDue(tx, quietMs, conversationId);

export const lockConversation = async (
  tx: Transaction,
  conversationId: ConversationId
) => {
  await tx
    .select({ id: conversationsTable.id })
    .from(conversationsTable)
    .where(eq(conversationsTable.id, conversationId))
    .for("update");
};

export const claimRun = async (
  tx: Transaction,
  conversation: SelectConversation
) => {
  const [latest] = await tx
    .select({ at: max(messagesTable.createdAt) })
    .from(messagesTable)
    .where(
      and(
        eq(messagesTable.conversationId, conversation.id),
        eq(messagesTable.author, "customer")
      )
    );

  if (latest?.at === null || latest?.at === undefined) {
    throw new Error(
      `Due conversation ${conversation.id} has no customer message`
    );
  }

  const answeredThrough = latest.at;

  const [pending] = await tx
    .update(agentRunsTable)
    .set({
      status: "running",
      attempts: sql`${agentRunsTable.attempts} + 1`,
      answeredThrough,
      startedAt: sql`now()`,
    })
    .where(
      and(
        eq(agentRunsTable.conversationId, conversation.id),
        eq(agentRunsTable.status, "pending")
      )
    )
    .returning();

  if (pending !== undefined) {
    return pending;
  }

  const [created] = await tx
    .insert(agentRunsTable)
    .values({
      businessId: conversation.businessId,
      conversationId: conversation.id,
      status: "running",
      attempts: 1,
      answeredThrough,
      startedAt: sql`now()`,
    })
    .returning();

  return created;
};

export const loadRunContext = async (
  tx: Transaction,
  conversation: SelectConversation,
  answeredThrough: Date
) => {
  const business = await tx.query.businessesTable.findFirst({
    where: { id: conversation.businessId },
  });

  const customer = await tx.query.customersTable.findFirst({
    where: { id: conversation.customerId },
  });

  const messages = await tx
    .select({ author: messagesTable.author, body: messagesTable.body })
    .from(messagesTable)
    .where(
      and(
        eq(messagesTable.conversationId, conversation.id),
        lte(messagesTable.createdAt, answeredThrough)
      )
    )
    .orderBy(asc(messagesTable.createdAt), asc(messagesTable.id));

  if (business === undefined || customer === undefined) {
    throw new Error(
      `Conversation ${conversation.id} lost its business or customer`
    );
  }

  return { conversation, business, customer, messages };
};

export type RunContext = Awaited<ReturnType<typeof loadRunContext>>;

export const customerMessagesSince = async (
  tx: Transaction,
  conversationId: ConversationId,
  since: Date,
  through?: Date
) => {
  const rows = await tx
    .select({ body: messagesTable.body })
    .from(messagesTable)
    .where(
      and(
        eq(messagesTable.conversationId, conversationId),
        eq(messagesTable.author, "customer"),
        gt(messagesTable.createdAt, since),
        through === undefined
          ? undefined
          : lte(messagesTable.createdAt, through)
      )
    )
    .orderBy(asc(messagesTable.createdAt), asc(messagesTable.id));

  return rows.map((row) => row.body);
};

export const customerTarget = (
  conversation: SelectConversation
): OutboxTarget => ({
  businessId: conversation.businessId,
  channel: conversation.channel,
});

export const sendToCustomer = async (
  tx: Transaction,
  conversation: SelectConversation,
  author: Extract<SelectMessage["author"], "ai" | "system">,
  text: string
) => {
  const [message] = await tx
    .insert(messagesTable)
    .values({
      businessId: conversation.businessId,
      conversationId: conversation.id,
      author,
      body: text,
    })
    .returning({ id: messagesTable.id });

  await tx
    .update(conversationsTable)
    .set({ lastMessageAt: sql`now()` })
    .where(eq(conversationsTable.id, conversation.id));

  await enqueueOutboxCommand(tx, customerTarget(conversation), {
    kind: "send_message",
    chatId: conversation.externalChatId,
    text,
  });

  return message.id;
};

export interface NewTicket {
  urgency: (typeof TICKET_URGENCIES)[number];
  category: (typeof ESCALATION_CATEGORIES)[number];
  handoffSummary: HandoffSummary;
}

export const openTicket = async (
  tx: Transaction,
  conversation: SelectConversation,
  { urgency, category, handoffSummary }: NewTicket
) => {
  const [business] = await tx
    .update(businessesTable)
    .set({ lastTicketNumber: sql`${businessesTable.lastTicketNumber} + 1` })
    .where(eq(businessesTable.id, conversation.businessId))
    .returning({ lastTicketNumber: businessesTable.lastTicketNumber });

  const [previous] = await tx
    .select({ id: ticketsTable.id, number: ticketsTable.number })
    .from(ticketsTable)
    .innerJoin(
      conversationsTable,
      eq(conversationsTable.id, ticketsTable.conversationId)
    )
    .where(
      and(
        eq(conversationsTable.customerId, conversation.customerId),
        eq(ticketsTable.status, "closed")
      )
    )
    .orderBy(desc(ticketsTable.closedAt))
    .limit(1);

  const [ticket] = await tx
    .insert(ticketsTable)
    .values({
      businessId: conversation.businessId,
      conversationId: conversation.id,
      number: business.lastTicketNumber,
      urgency,
      escalationCategory: category,
      handoffSummary,
      previousTicketId: previous?.id,
    })
    .returning();

  return { ticket, previousTicketNumber: previous?.number ?? null };
};

export type RunRecord = ModelUsage & {
  durationMs: number;
  error: string | null;
};

const addedTo = (column: Column, attempt: number | null) =>
  attempt === null ? sql`${column}` : sql`coalesce(${column}, 0) + ${attempt}`;

const withAttemptAdded = (record: RunRecord) => ({
  ...record,
  inputTokens: addedTo(agentRunsTable.inputTokens, record.inputTokens),
  outputTokens: addedTo(agentRunsTable.outputTokens, record.outputTokens),
  reasoningTokens: addedTo(
    agentRunsTable.reasoningTokens,
    record.reasoningTokens
  ),
  cacheReadTokens: addedTo(
    agentRunsTable.cacheReadTokens,
    record.cacheReadTokens
  ),
  cacheWriteTokens: addedTo(
    agentRunsTable.cacheWriteTokens,
    record.cacheWriteTokens
  ),
  costUsd: addedTo(agentRunsTable.costUsd, record.costUsd),
});

export type RunEnd = Pick<
  InsertAgentRun,
  "decision" | "sources" | "messageId"
> & { status: "succeeded" | "failed" };

export const finishRun = async (
  tx: Transaction,
  runId: AgentRunId,
  end: RunEnd,
  record: RunRecord
) => {
  await tx
    .update(agentRunsTable)
    .set({ ...withAttemptAdded(record), ...end, finishedAt: sql`now()` })
    .where(eq(agentRunsTable.id, runId));
};

export const scheduleRetry = async (
  tx: Transaction,
  runId: AgentRunId,
  retryInMs: number,
  record: RunRecord
) => {
  await tx
    .update(agentRunsTable)
    .set({
      ...withAttemptAdded(record),
      status: "pending",
      nextAttemptAt: sql`now() + make_interval(secs => ${retryInMs / 1000})`,
    })
    .where(eq(agentRunsTable.id, runId));
};

export const requeueInterruptedRuns = async (db: DB) => {
  await db
    .update(agentRunsTable)
    .set({ status: "pending", attempts: sql`${agentRunsTable.attempts} - 1` })
    .where(eq(agentRunsTable.status, "running"));
};
