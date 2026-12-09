import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";

import type {
  BusinessId,
  KnowledgeCheckId,
  KnowledgeDocumentId,
  QaEntryId,
} from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { id, pgTable, timestamps, timestamptz } from "./table.ts";

export const KNOWLEDGE_CHECK_STATUSES = [
  "pending",
  "running",
  "succeeded",
  "failed",
] as const;

export const KNOWLEDGE_WARNING_KINDS = [
  "conflict",
  "outdated",
  "unclear",
] as const;

export type KnowledgeWarningSource =
  | {
      kind: "knowledge_document";
      knowledgeDocumentId: KnowledgeDocumentId;
      title: string;
    }
  | { kind: "qa_entry"; qaEntryId: QaEntryId; question: string };

export const knowledgeChecksTable = pgTable(
  "knowledge_checks",
  (t) => ({
    id: id("knowledgeCheck"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    status: t
      .text({ enum: KNOWLEDGE_CHECK_STATUSES })
      .notNull()
      .default("pending"),
    attempts: t.integer().notNull().default(0),
    dueAt: timestamptz().notNull().defaultNow(),
    model: t.text(),
    inputTokens: t.integer(),
    outputTokens: t.integer(),
    costUsd: t.numeric({ precision: 12, scale: 8, mode: "number" }),
    error: t.text(),
    startedAt: timestamptz(),
    finishedAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("knowledge_checks_one_pending_idx")
      .on(table.businessId)
      .where(sql`${table.status} = 'pending'`),
    index("knowledge_checks_due_idx").on(table.status, table.dueAt),
    index("knowledge_checks_business_idx").on(
      table.businessId,
      table.createdAt
    ),
  ]
);

export const knowledgeWarningsTable = pgTable(
  "knowledge_warnings",
  (t) => ({
    id: id("knowledgeWarning"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    knowledgeCheckId: t
      .text()
      .$type<KnowledgeCheckId>()
      .notNull()
      .references(() => knowledgeChecksTable.id),
    kind: t.text({ enum: KNOWLEDGE_WARNING_KINDS }).notNull(),
    sources: t.jsonb().$type<KnowledgeWarningSource[]>().notNull(),
    passage: t.text().notNull(),
    reason: t.text().notNull(),
    dismissedAt: timestamptz(),
    dismissedBy: t.text(),
    ...timestamps(),
  }),
  (table) => [
    index("knowledge_warnings_business_idx").on(
      table.businessId,
      table.dismissedAt
    ),
  ]
);

export type SelectKnowledgeCheck = typeof knowledgeChecksTable.$inferSelect;

export type SelectKnowledgeWarning = typeof knowledgeWarningsTable.$inferSelect;

export type InsertKnowledgeWarning = typeof knowledgeWarningsTable.$inferInsert;
