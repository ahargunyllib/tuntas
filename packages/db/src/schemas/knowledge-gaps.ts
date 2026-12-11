import { sql } from "drizzle-orm";
import { index, primaryKey, uniqueIndex } from "drizzle-orm/pg-core";

import type {
  BusinessId,
  KnowledgeGapRunId,
  KnowledgeGapSuggestionId,
  QaEntryId,
  TicketId,
} from "../id.ts";
import { authUsersTable } from "./auth.ts";
import { businessesTable } from "./businesses.ts";
import { qaEntriesTable } from "./knowledge.ts";
import { id, pgTable, timestamps, timestamptz } from "./table.ts";
import { ticketsTable } from "./tickets.ts";

export const KNOWLEDGE_GAP_RUN_STATUSES = [
  "running",
  "succeeded",
  "failed",
] as const;

export const knowledgeGapRunsTable = pgTable(
  "knowledge_gap_runs",
  (t) => ({
    id: id("knowledgeGapRun"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    status: t
      .text({ enum: KNOWLEDGE_GAP_RUN_STATUSES })
      .notNull()
      .default("running"),
    tickets: t.integer().notNull(),
    model: t.text(),
    inputTokens: t.integer(),
    outputTokens: t.integer(),
    costUsd: t.numeric({ precision: 12, scale: 8, mode: "number" }),
    error: t.text(),
    startedAt: timestamptz().notNull().defaultNow(),
    finishedAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("knowledge_gap_runs_one_running_idx")
      .on(table.businessId)
      .where(sql`${table.status} = 'running'`),
    index("knowledge_gap_runs_business_idx").on(
      table.businessId,
      table.startedAt
    ),
  ]
);

export const knowledgeGapSuggestionsTable = pgTable(
  "knowledge_gap_suggestions",
  (t) => ({
    id: id("knowledgeGapSuggestion"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    knowledgeGapRunId: t
      .text()
      .$type<KnowledgeGapRunId>()
      .notNull()
      .references(() => knowledgeGapRunsTable.id),
    question: t.text().notNull(),
    customersWanted: t.text().notNull(),
    dismissedAt: timestamptz(),
    dismissedBy: t.text().references(() => authUsersTable.id),
    savedAt: timestamptz(),
    qaEntryId: t
      .text()
      .$type<QaEntryId>()
      .references(() => qaEntriesTable.id, { onDelete: "set null" }),
    ...timestamps(),
  }),
  (table) => [
    index("knowledge_gap_suggestions_business_idx").on(
      table.businessId,
      table.createdAt
    ),
  ]
);

export const knowledgeGapSuggestionTicketsTable = pgTable(
  "knowledge_gap_suggestion_tickets",
  (t) => ({
    knowledgeGapSuggestionId: t
      .text()
      .$type<KnowledgeGapSuggestionId>()
      .notNull()
      .references(() => knowledgeGapSuggestionsTable.id, {
        onDelete: "cascade",
      }),
    ticketId: t
      .text()
      .$type<TicketId>()
      .notNull()
      .references(() => ticketsTable.id),
  }),
  (table) => [
    primaryKey({ columns: [table.knowledgeGapSuggestionId, table.ticketId] }),
    index("knowledge_gap_suggestion_tickets_ticket_idx").on(table.ticketId),
  ]
);

export type SelectKnowledgeGapRun = typeof knowledgeGapRunsTable.$inferSelect;

export type SelectKnowledgeGapSuggestion =
  typeof knowledgeGapSuggestionsTable.$inferSelect;
