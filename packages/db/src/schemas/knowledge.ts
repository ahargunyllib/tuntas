import { businessesTable } from "./businesses.ts";
import { id, pgTable, timestamps } from "./table.ts";

export const knowledgeDocumentsTable = pgTable("knowledge_documents", (t) => ({
  id: id("knowledgeDocument"),
  businessId: t
    .text()
    .notNull()
    .references(() => businessesTable.id),
  title: t.text().notNull(),
  body: t.text().notNull(),
  ...timestamps(),
}));

export type SelectKnowledgeDocument =
  typeof knowledgeDocumentsTable.$inferSelect;

export type InsertKnowledgeDocument =
  typeof knowledgeDocumentsTable.$inferInsert;
