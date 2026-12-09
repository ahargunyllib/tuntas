import type {
  BusinessId,
  DB,
  InsertKnowledgeDocument,
  KnowledgeDocumentId,
  SelectKnowledgeDocument,
} from "@tuntas/db";
import { Result } from "better-result";

import type { Executor, Transaction } from "../../shared/database.ts";
import { KnowledgeDocumentNotFound, KnowledgeLimitReached } from "./errors.ts";
import {
  exceedsKnowledgeLimit,
  KNOWLEDGE_LIMIT,
  knowledgeCharacters,
  labelKnowledge,
} from "./policy.ts";
import {
  deleteKnowledgeDocument,
  findKnowledgeDocument,
  insertKnowledgeDocument,
  listKnowledgeDocuments,
  lockBusinessKnowledge,
  updateKnowledgeDocument,
} from "./repository.ts";

type DocumentText = Pick<SelectKnowledgeDocument, "title" | "body">;

export const loadKnowledge = async (db: Executor, businessId: BusinessId) =>
  labelKnowledge(await listKnowledgeDocuments(db, businessId));

export const listKnowledge = async (db: Executor, businessId: BusinessId) => {
  const documents = await listKnowledgeDocuments(db, businessId);

  return {
    documents,
    characters: knowledgeCharacters(documents),
    limit: KNOWLEDGE_LIMIT,
  };
};

export const getKnowledgeDocument = async (
  db: Executor,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId
) => {
  const document = await findKnowledgeDocument(db, businessId, documentId);

  return document === undefined
    ? Result.err(notFound(documentId))
    : Result.ok(document);
};

const notFound = (documentId: KnowledgeDocumentId) =>
  new KnowledgeDocumentNotFound({
    message: `No Knowledge document ${documentId}`,
  });

const charactersWith = async (
  tx: Transaction,
  businessId: BusinessId,
  replacing: KnowledgeDocumentId | null,
  body: string
) => {
  const documents = await listKnowledgeDocuments(tx, businessId);
  const others = documents.filter(({ id }) => id !== replacing);

  const characters = knowledgeCharacters(others) + body.length;

  return exceedsKnowledgeLimit(characters)
    ? Result.err(
        new KnowledgeLimitReached({
          message: `Knowledge would hold ${String(characters)} characters, over the limit of ${String(KNOWLEDGE_LIMIT)}`,
          limit: KNOWLEDGE_LIMIT,
          characters,
        })
      )
    : Result.ok(characters);
};

export const addKnowledgeDocument = async (
  db: DB,
  businessId: BusinessId,
  document: Omit<InsertKnowledgeDocument, "businessId">
) =>
  await db.transaction(async (tx) => {
    await lockBusinessKnowledge(tx, businessId);

    const room = await charactersWith(tx, businessId, null, document.body);

    if (room.isErr()) {
      return Result.err(room.error);
    }

    return Result.ok(
      await insertKnowledgeDocument(tx, { ...document, businessId })
    );
  });

export const editKnowledgeDocument = async (
  db: DB,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId,
  changes: DocumentText
) =>
  await db.transaction(async (tx) => {
    await lockBusinessKnowledge(tx, businessId);

    const current = await findKnowledgeDocument(tx, businessId, documentId);

    if (current === undefined) {
      return Result.err(notFound(documentId));
    }

    const room = await charactersWith(tx, businessId, documentId, changes.body);

    if (room.isErr()) {
      return Result.err(room.error);
    }

    return Result.ok(
      await updateKnowledgeDocument(tx, businessId, documentId, changes)
    );
  });

export const removeKnowledgeDocument = async (
  db: DB,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId
) =>
  (await deleteKnowledgeDocument(db, businessId, documentId))
    ? Result.ok(documentId)
    : Result.err(notFound(documentId));
