import {
  agentRunsTable,
  businessesTable,
  conversationsTable,
  eventsTable,
  messagesTable,
  ticketsTable,
} from "@tuntas/db";
import type { ConversationId, CONVERSATION_OUTCOMES, DB } from "@tuntas/db";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { createRequestLogger } from "evlog";

import type { Executor } from "../../shared/database.ts";
import { startWorker } from "../../shared/worker.ts";
import type { WorkerOptions } from "../../shared/worker.ts";
import { outcomeAfterIdleTime } from "./policy.ts";

type ConversationOutcome = (typeof CONVERSATION_OUTCOMES)[number];

type CloseReason = "idle_time" | "ticket_closed";

const IDLE_CLOSE_BATCH = 100;

export const closeConversation = async (
  tx: Executor,
  conversationId: ConversationId,
  outcome: ConversationOutcome,
  reason: CloseReason
) => {
  const [closed] = await tx
    .update(conversationsTable)
    .set({ status: "closed", outcome, closedAt: sql`now()` })
    .where(
      and(
        eq(conversationsTable.id, conversationId),
        eq(conversationsTable.status, "open")
      )
    )
    .returning({ businessId: conversationsTable.businessId });

  if (closed === undefined) {
    return false;
  }

  await tx.insert(eventsTable).values({
    businessId: closed.businessId,
    type: "conversation.closed",
    subjectId: conversationId,
    data: { outcome, reason },
  });

  return true;
};

const lastFinishedRun = sql`(
  select max(${agentRunsTable.answeredThrough}) from ${agentRunsTable}
  where ${agentRunsTable.conversationId} = ${conversationsTable.id}
    and ${agentRunsTable.status} in ('succeeded', 'failed')
)`;

const isIdle = sql`
  ${conversationsTable.status} = 'open'
  and ${conversationsTable.lastMessageAt} < now() - make_interval(hours => ${businessesTable.conversationIdleHours})
  and not exists (
    select 1 from ${ticketsTable}
    where ${ticketsTable.conversationId} = ${conversationsTable.id}
      and ${ticketsTable.status} <> 'closed'
  )
`;

export const closeIdleConversations = async (db: DB) =>
  await db.transaction(async (tx) => {
    const idle = await tx
      .select({
        id: conversationsTable.id,
        businessId: conversationsTable.businessId,
        hasTicket: sql<boolean>`exists (
          select 1 from ${ticketsTable}
          where ${ticketsTable.conversationId} = ${conversationsTable.id}
        )`,
        lastAgentRunReplied: sql<boolean>`coalesce((
          select ${agentRunsTable.decision} = 'reply' from ${agentRunsTable}
          where ${agentRunsTable.conversationId} = ${conversationsTable.id}
            and ${agentRunsTable.status} in ('succeeded', 'failed')
          order by ${agentRunsTable.answeredThrough} desc
          limit 1
        ), false)`,
        customerMessageAfterLastAgentRun: sql<boolean>`exists (
          select 1 from ${messagesTable}
          where ${messagesTable.conversationId} = ${conversationsTable.id}
            and ${messagesTable.author} = 'customer'
            and ${messagesTable.createdAt} > coalesce(${lastFinishedRun}, '-infinity')
        )`,
      })
      .from(conversationsTable)
      .innerJoin(
        businessesTable,
        eq(businessesTable.id, conversationsTable.businessId)
      )
      .where(isIdle)
      .orderBy(asc(conversationsTable.lastMessageAt))
      .limit(IDLE_CLOSE_BATCH)
      .for("update", { of: conversationsTable, skipLocked: true });

    if (idle.length === 0) {
      return [];
    }

    const closing = idle.map((conversation) => ({
      id: conversation.id,
      businessId: conversation.businessId,
      outcome: outcomeAfterIdleTime(conversation),
    }));

    await tx
      .update(conversationsTable)
      .set({
        status: "closed",
        closedAt: sql`now()`,
        outcome: sql`case ${conversationsTable.id} ${sql.join(
          closing.map(
            (conversation) =>
              sql`when ${conversation.id} then ${conversation.outcome}`
          ),
          sql` `
        )} end`,
      })
      .where(
        inArray(
          conversationsTable.id,
          closing.map((conversation) => conversation.id)
        )
      );
    await tx.insert(eventsTable).values(
      closing.map((conversation) => ({
        businessId: conversation.businessId,
        type: "conversation.closed",
        subjectId: conversation.id,
        data: { outcome: conversation.outcome, reason: "idle_time" },
      }))
    );

    return closing;
  });

const closeIdleBatch = async (db: DB) => {
  const closed = await closeIdleConversations(db);

  if (closed.length > 0) {
    const log = createRequestLogger({ operation: "conversation_idle_close" });

    const outcomes = Object.groupBy(
      closed,
      (conversation) => conversation.outcome
    );

    log.set({
      idleClose: {
        closed: closed.length,
        aiAnswered: outcomes.ai_answered?.length ?? 0,
        escalated: outcomes.escalated?.length ?? 0,
        abandoned: outcomes.abandoned?.length ?? 0,
      },
    });
    log.emit();
  }

  return closed.length === IDLE_CLOSE_BATCH;
};

export const startIdleCloseWorker = (
  db: DB,
  options: Omit<WorkerOptions, "name" | "lanes" | "wakeDelayMs">,
  shutdown: AbortSignal
) =>
  startWorker(
    async () => await closeIdleBatch(db),
    { ...options, name: "conversation_idle_close", lanes: 1, wakeDelayMs: 0 },
    shutdown
  );
