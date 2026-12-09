import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";

import type { BusinessId } from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { id, pgTable, timestamps } from "./table.ts";

export const KNOWLEDGE_ORIGINS = [
  "manual",
  "url",
  "upload",
  "onboarding",
] as const;

export const ONBOARDING_QUESTIONS = [
  "openingHours",
  "contact",
  "returnsAndCancellations",
  "delivery",
  "payment",
] as const;

export type OnboardingAnswers = Partial<
  Record<(typeof ONBOARDING_QUESTIONS)[number], string>
>;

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
    onboardingAnswers: t.jsonb().$type<OnboardingAnswers>(),
    ...timestamps(),
  }),
  (table) => [
    index("knowledge_documents_business_idx").on(
      table.businessId,
      table.createdAt
    ),
    uniqueIndex("knowledge_documents_one_onboarding_idx")
      .on(table.businessId)
      .where(sql`${table.origin} = 'onboarding'`),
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
