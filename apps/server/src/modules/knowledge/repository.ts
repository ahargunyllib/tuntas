import { businessesTable, knowledgeDocumentsTable } from "@tuntas/db";
import type {
  BusinessId,
  InsertKnowledgeDocument,
  KnowledgeDocumentId,
} from "@tuntas/db";
import { and, eq } from "drizzle-orm";

import type { Executor } from "../../shared/database.ts";

export const lockBusinessKnowledge = async (
  db: Executor,
  businessId: BusinessId
) => {
  await db
    .select({ id: businessesTable.id })
    .from(businessesTable)
    .where(eq(businessesTable.id, businessId))
    .for("update");
};

export const listKnowledgeDocuments = async (
  db: Executor,
  businessId: BusinessId
) =>
  await db.query.knowledgeDocumentsTable.findMany({
    where: { businessId },
    orderBy: { createdAt: "asc", id: "asc" },
  });

export const findKnowledgeDocument = async (
  db: Executor,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId
) =>
  await db.query.knowledgeDocumentsTable.findFirst({
    where: { id: documentId, businessId },
  });

export const insertKnowledgeDocument = async (
  db: Executor,
  document: InsertKnowledgeDocument
) => {
  const [inserted] = await db
    .insert(knowledgeDocumentsTable)
    .values(document)
    .returning();

  return inserted;
};

export const updateKnowledgeDocument = async (
  db: Executor,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId,
  changes: Pick<InsertKnowledgeDocument, "title" | "body">
) => {
  const [updated] = await db
    .update(knowledgeDocumentsTable)
    .set(changes)
    .where(
      and(
        eq(knowledgeDocumentsTable.id, documentId),
        eq(knowledgeDocumentsTable.businessId, businessId)
      )
    )
    .returning();

  return updated;
};

export const deleteKnowledgeDocument = async (
  db: Executor,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId
) => {
  const deleted = await db
    .delete(knowledgeDocumentsTable)
    .where(
      and(
        eq(knowledgeDocumentsTable.id, documentId),
        eq(knowledgeDocumentsTable.businessId, businessId)
      )
    )
    .returning({ id: knowledgeDocumentsTable.id });

  return deleted.length > 0;
};
