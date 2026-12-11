import {
  createId,
  knowledgeGapRunsTable,
  knowledgeGapSuggestionTicketsTable,
  knowledgeGapSuggestionsTable,
  messagesTable,
  ticketsTable,
} from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  KnowledgeGapRunId,
  KnowledgeGapSuggestionId,
  QaEntryId,
} from "@tuntas/db";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
} from "drizzle-orm";

import type { Executor, Transaction } from "../../shared/database.ts";
import { MAX_KNOWLEDGE_GAP_TICKETS } from "./policy.ts";
import type { FoundGap } from "./policy.ts";

export interface RunRecord {
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  error: string | null;
}

const isOpen = and(
  isNull(knowledgeGapSuggestionsTable.dismissedAt),
  isNull(knowledgeGapSuggestionsTable.savedAt)
);

export const listMissingKnowledgeTickets = async (
  db: Executor,
  businessId: BusinessId,
  since: Date
) =>
  await db
    .select({
      id: ticketsTable.id,
      createdAt: ticketsTable.createdAt,
      handoffSummary: ticketsTable.handoffSummary,
    })
    .from(ticketsTable)
    .where(
      and(
        eq(ticketsTable.businessId, businessId),
        eq(ticketsTable.escalationCategory, "missing_knowledge"),
        gte(ticketsTable.createdAt, since)
      )
    )
    .orderBy(desc(ticketsTable.createdAt))
    .limit(MAX_KNOWLEDGE_GAP_TICKETS);

export const failStaleRuns = async (
  db: Executor,
  businessId: BusinessId,
  startedBefore: Date
) => {
  await db
    .update(knowledgeGapRunsTable)
    .set({
      status: "failed",
      error: "Interrupted before it finished",
      finishedAt: new Date(),
    })
    .where(
      and(
        eq(knowledgeGapRunsTable.businessId, businessId),
        eq(knowledgeGapRunsTable.status, "running"),
        lt(knowledgeGapRunsTable.startedAt, startedBefore)
      )
    );
};

export const latestRun = async (db: Executor, businessId: BusinessId) => {
  const [run] = await db
    .select()
    .from(knowledgeGapRunsTable)
    .where(eq(knowledgeGapRunsTable.businessId, businessId))
    .orderBy(desc(knowledgeGapRunsTable.startedAt))
    .limit(1);

  return run;
};

export const lastSucceededRun = async (
  db: Executor,
  businessId: BusinessId
) => {
  const [run] = await db
    .select()
    .from(knowledgeGapRunsTable)
    .where(
      and(
        eq(knowledgeGapRunsTable.businessId, businessId),
        eq(knowledgeGapRunsTable.status, "succeeded")
      )
    )
    .orderBy(desc(knowledgeGapRunsTable.startedAt))
    .limit(1);

  return run;
};

export const startRun = async (
  db: Executor,
  businessId: BusinessId,
  tickets: number
) => {
  const [run] = await db
    .insert(knowledgeGapRunsTable)
    .values({ businessId, tickets })
    .onConflictDoNothing()
    .returning();

  return run;
};

export const finishRun = async (
  db: Executor,
  runId: KnowledgeGapRunId,
  status: "succeeded" | "failed",
  record: RunRecord
) => {
  await db
    .update(knowledgeGapRunsTable)
    .set({ ...record, status, finishedAt: new Date() })
    .where(eq(knowledgeGapRunsTable.id, runId));
};

export const listHandledTicketIds = async (
  db: Executor,
  businessId: BusinessId
) => {
  const rows = await db
    .select({ ticketId: knowledgeGapSuggestionTicketsTable.ticketId })
    .from(knowledgeGapSuggestionTicketsTable)
    .innerJoin(
      knowledgeGapSuggestionsTable,
      eq(
        knowledgeGapSuggestionsTable.id,
        knowledgeGapSuggestionTicketsTable.knowledgeGapSuggestionId
      )
    )
    .where(
      and(
        eq(knowledgeGapSuggestionsTable.businessId, businessId),
        or(
          isNotNull(knowledgeGapSuggestionsTable.dismissedAt),
          isNotNull(knowledgeGapSuggestionsTable.savedAt)
        )
      )
    );

  return new Set(rows.map(({ ticketId }) => ticketId));
};

export const replaceOpenSuggestions = async (
  tx: Transaction,
  businessId: BusinessId,
  runId: KnowledgeGapRunId,
  raised: FoundGap[]
) => {
  await tx
    .delete(knowledgeGapSuggestionsTable)
    .where(
      and(eq(knowledgeGapSuggestionsTable.businessId, businessId), isOpen)
    );

  if (raised.length === 0) {
    return;
  }

  const suggestions = raised.map((gap) => ({
    ...gap,
    id: createId("knowledgeGapSuggestion"),
  }));

  await tx.insert(knowledgeGapSuggestionsTable).values(
    suggestions.map(({ id, question, customersWanted }) => ({
      id,
      businessId,
      knowledgeGapRunId: runId,
      question,
      customersWanted,
    }))
  );

  await tx.insert(knowledgeGapSuggestionTicketsTable).values(
    suggestions.flatMap(({ id, ticketIds }) =>
      ticketIds.map((ticketId) => ({
        knowledgeGapSuggestionId: id,
        ticketId,
      }))
    )
  );
};

export const listOpenSuggestionTickets = async (
  db: Executor,
  businessId: BusinessId
) =>
  await db
    .select({
      suggestionId: knowledgeGapSuggestionsTable.id,
      question: knowledgeGapSuggestionsTable.question,
      customersWanted: knowledgeGapSuggestionsTable.customersWanted,
      suggestedAt: knowledgeGapSuggestionsTable.createdAt,
      ticketId: ticketsTable.id,
      ticketNumber: ticketsTable.number,
      conversationId: ticketsTable.conversationId,
      openedAt: ticketsTable.createdAt,
      closedAt: ticketsTable.closedAt,
    })
    .from(knowledgeGapSuggestionsTable)
    .innerJoin(
      knowledgeGapSuggestionTicketsTable,
      eq(
        knowledgeGapSuggestionTicketsTable.knowledgeGapSuggestionId,
        knowledgeGapSuggestionsTable.id
      )
    )
    .innerJoin(
      ticketsTable,
      eq(ticketsTable.id, knowledgeGapSuggestionTicketsTable.ticketId)
    )
    .where(and(eq(knowledgeGapSuggestionsTable.businessId, businessId), isOpen))
    .orderBy(
      asc(knowledgeGapSuggestionsTable.createdAt),
      asc(knowledgeGapSuggestionsTable.id),
      asc(ticketsTable.createdAt)
    );

export const listOperatorReplies = async (
  db: Executor,
  businessId: BusinessId,
  conversationIds: ConversationId[]
) =>
  conversationIds.length === 0
    ? []
    : await db
        .select({
          conversationId: messagesTable.conversationId,
          body: messagesTable.body,
          sentAt: messagesTable.createdAt,
        })
        .from(messagesTable)
        .where(
          and(
            eq(messagesTable.businessId, businessId),
            eq(messagesTable.author, "operator"),
            inArray(messagesTable.conversationId, conversationIds)
          )
        )
        .orderBy(asc(messagesTable.createdAt));

export const lockOpenSuggestion = async (
  tx: Transaction,
  businessId: BusinessId,
  suggestionId: KnowledgeGapSuggestionId
) => {
  const [suggestion] = await tx
    .select({ id: knowledgeGapSuggestionsTable.id })
    .from(knowledgeGapSuggestionsTable)
    .where(
      and(
        eq(knowledgeGapSuggestionsTable.id, suggestionId),
        eq(knowledgeGapSuggestionsTable.businessId, businessId),
        isOpen
      )
    )
    .for("update");

  return suggestion;
};

export const markSuggestionSaved = async (
  tx: Transaction,
  suggestionId: KnowledgeGapSuggestionId,
  qaEntryId: QaEntryId
) => {
  await tx
    .update(knowledgeGapSuggestionsTable)
    .set({ savedAt: new Date(), qaEntryId })
    .where(eq(knowledgeGapSuggestionsTable.id, suggestionId));
};

export const dismissSuggestion = async (
  db: Executor,
  businessId: BusinessId,
  suggestionId: KnowledgeGapSuggestionId,
  dismissedBy: string
) => {
  const [dismissed] = await db
    .update(knowledgeGapSuggestionsTable)
    .set({ dismissedAt: new Date(), dismissedBy })
    .where(
      and(
        eq(knowledgeGapSuggestionsTable.id, suggestionId),
        eq(knowledgeGapSuggestionsTable.businessId, businessId),
        isOpen
      )
    )
    .returning({ id: knowledgeGapSuggestionsTable.id });

  return dismissed;
};
