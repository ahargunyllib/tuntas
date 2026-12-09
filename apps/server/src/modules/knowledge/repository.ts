import {
  businessesTable,
  knowledgeDocumentsTable,
  qaEntriesTable,
} from "@tuntas/db";
import type {
  BusinessId,
  InsertKnowledgeDocument,
  InsertQaEntry,
  KnowledgeDocumentId,
  QaEntryId,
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

export const findOnboardingDocument = async (
  db: Executor,
  businessId: BusinessId
) =>
  await db.query.knowledgeDocumentsTable.findFirst({
    where: { businessId, origin: "onboarding" },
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
  changes: Pick<InsertKnowledgeDocument, "title" | "body" | "onboardingAnswers">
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

export const listQaEntries = async (db: Executor, businessId: BusinessId) =>
  await db.query.qaEntriesTable.findMany({
    where: { businessId },
    orderBy: { createdAt: "asc", id: "asc" },
  });

export const findQaEntry = async (
  db: Executor,
  businessId: BusinessId,
  qaEntryId: QaEntryId
) =>
  await db.query.qaEntriesTable.findFirst({
    where: { id: qaEntryId, businessId },
  });

export const insertQaEntry = async (db: Executor, entry: InsertQaEntry) => {
  const [inserted] = await db.insert(qaEntriesTable).values(entry).returning();

  return inserted;
};

export const updateQaEntry = async (
  db: Executor,
  businessId: BusinessId,
  qaEntryId: QaEntryId,
  changes: Pick<InsertQaEntry, "question" | "answer">
) => {
  const [updated] = await db
    .update(qaEntriesTable)
    .set(changes)
    .where(
      and(
        eq(qaEntriesTable.id, qaEntryId),
        eq(qaEntriesTable.businessId, businessId)
      )
    )
    .returning();

  return updated;
};

export const deleteQaEntry = async (
  db: Executor,
  businessId: BusinessId,
  qaEntryId: QaEntryId
) => {
  const deleted = await db
    .delete(qaEntriesTable)
    .where(
      and(
        eq(qaEntriesTable.id, qaEntryId),
        eq(qaEntriesTable.businessId, businessId)
      )
    )
    .returning({ id: qaEntriesTable.id });

  return deleted.length > 0;
};
