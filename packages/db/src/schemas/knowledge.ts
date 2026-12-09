import { index } from "drizzle-orm/pg-core";

import type { BusinessId } from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { id, pgTable, timestamps } from "./table.ts";

export const KNOWLEDGE_ORIGINS = ["manual", "url", "upload"] as const;

export const knowledgeDocumentsTable = pgTable(
  "knowledge_documents",
  (t) => ({
    id: id("knowledgeDocument"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    title: t.text().notNull(),
    body: t.text().notNull(),
    origin: t.text({ enum: KNOWLEDGE_ORIGINS }).notNull().default("manual"),
    sourceUrl: t.text(),
    fileName: t.text(),
    ...timestamps(),
  }),
  (table) => [
    index("knowledge_documents_business_idx").on(
      table.businessId,
      table.createdAt
    ),
  ]
);

export type SelectKnowledgeDocument =
  typeof knowledgeDocumentsTable.$inferSelect;

export type InsertKnowledgeDocument =
  typeof knowledgeDocumentsTable.$inferInsert;

export const qaEntriesTable = pgTable(
  "qa_entries",
  (t) => ({
    id: id("qaEntry"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    question: t.text().notNull(),
    answer: t.text().notNull(),
    ...timestamps(),
  }),
  (table) => [
    index("qa_entries_business_idx").on(table.businessId, table.createdAt),
  ]
);

export type SelectQaEntry = typeof qaEntriesTable.$inferSelect;

export type InsertQaEntry = typeof qaEntriesTable.$inferInsert;
