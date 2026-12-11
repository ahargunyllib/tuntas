import type {
  BusinessId,
  DB,
  InsertKnowledgeDocument,
  KnowledgeDocumentId,
  KnowledgeGapSuggestionId,
  QaEntryId,
  SelectKnowledgeDocument,
  SelectQaEntry,
} from "@tuntas/db";
import { Result } from "better-result";

import type { Executor, Transaction } from "../../shared/database.ts";
import {
  answerKnowledgeGapSuggestion,
  lockKnowledgeGapSuggestion,
} from "../knowledge-gaps/service.ts";
import type { ToolHttpClient } from "../tools/http.ts";
import { KNOWLEDGE_CHECK_DELAY_MS } from "./check-policy.ts";
import {
  deleteWarningsAbout,
  scheduleKnowledgeChecks,
} from "./check-repository.ts";
import {
  KnowledgeDocumentNotFound,
  KnowledgeLimitReached,
  KnowledgeSourceEmpty,
  QaEntryNotFound,
} from "./errors.ts";
import {
  fileToText,
  pageToMarkdown,
  titleFromFileName,
  uploadKindOf,
} from "./extract.ts";
import { onboardingDocument } from "./onboarding.ts";
import type { OnboardingForm } from "./onboarding.ts";
import { fetchPage, PAGE_TIMEOUT_MS } from "./page.ts";
import {
  exceedsKnowledgeLimit,
  KNOWLEDGE_LIMIT,
  knowledgeCharacters,
  labelKnowledge,
} from "./policy.ts";
import {
  deleteKnowledgeDocument,
  deleteQaEntry,
  findKnowledgeDocument,
  findOnboardingDocument,
  findQaEntry,
  insertKnowledgeDocument,
  insertQaEntry,
  listKnowledgeDocuments,
  listQaEntries,
  lockBusinessKnowledge,
  updateKnowledgeDocument,
  updateQaEntry,
} from "./repository.ts";

type DocumentText = Pick<SelectKnowledgeDocument, "title" | "body">;

type QaEntryText = Pick<SelectQaEntry, "question" | "answer">;

type KnowledgeChange =
  | { kind: "document"; replacing: KnowledgeDocumentId | null; body: string }
  | { kind: "qa_entry"; replacing: QaEntryId | null; entry: QaEntryText };

const scheduleCheck = async (tx: Transaction, businessId: BusinessId) => {
  await scheduleKnowledgeChecks(tx, [businessId], KNOWLEDGE_CHECK_DELAY_MS);
};

export const loadKnowledge = async (db: Executor, businessId: BusinessId) =>
  labelKnowledge(
    await listKnowledgeDocuments(db, businessId),
    await listQaEntries(db, businessId)
  );

export const listKnowledge = async (db: Executor, businessId: BusinessId) => {
  const documents = await listKnowledgeDocuments(db, businessId);
  const qaEntries = await listQaEntries(db, businessId);

  return {
    documents,
    qaEntries,
    characters: knowledgeCharacters(documents, qaEntries),
    limit: KNOWLEDGE_LIMIT,
  };
};

const documentNotFound = (documentId: KnowledgeDocumentId) =>
  new KnowledgeDocumentNotFound({
    message: `No Knowledge document ${documentId}`,
  });

const qaEntryNotFound = (qaEntryId: QaEntryId) =>
  new QaEntryNotFound({ message: `No Q&A entry ${qaEntryId}` });

export const getKnowledgeDocument = async (
  db: Executor,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId
) => {
  const document = await findKnowledgeDocument(db, businessId, documentId);

  return document === undefined
    ? Result.err(documentNotFound(documentId))
    : Result.ok(document);
};

const charactersAfter = async (
  tx: Transaction,
  businessId: BusinessId,
  change: KnowledgeChange
) => {
  const documents = await listKnowledgeDocuments(tx, businessId);
  const qaEntries = await listQaEntries(tx, businessId);

  const characters =
    change.kind === "document"
      ? knowledgeCharacters(
          [
            ...documents.filter(({ id }) => id !== change.replacing),
            { body: change.body },
          ],
          qaEntries
        )
      : knowledgeCharacters(documents, [
          ...qaEntries.filter(({ id }) => id !== change.replacing),
          change.entry,
        ]);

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

    const room = await charactersAfter(tx, businessId, {
      kind: "document",
      replacing: null,
      body: document.body,
    });

    if (room.isErr()) {
      return Result.err(room.error);
    }

    await scheduleCheck(tx, businessId);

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

    if (
      (await findKnowledgeDocument(tx, businessId, documentId)) === undefined
    ) {
      return Result.err(documentNotFound(documentId));
    }

    const room = await charactersAfter(tx, businessId, {
      kind: "document",
      replacing: documentId,
      body: changes.body,
    });

    if (room.isErr()) {
      return Result.err(room.error);
    }

    await scheduleCheck(tx, businessId);

    return Result.ok(
      await updateKnowledgeDocument(tx, businessId, documentId, changes)
    );
  });

export const removeKnowledgeDocument = async (
  db: DB,
  businessId: BusinessId,
  documentId: KnowledgeDocumentId
) =>
  await db.transaction(async (tx) => {
    await lockBusinessKnowledge(tx, businessId);

    if (!(await deleteKnowledgeDocument(tx, businessId, documentId))) {
      return Result.err(documentNotFound(documentId));
    }

    await deleteWarningsAbout(tx, businessId, documentId);
    await scheduleCheck(tx, businessId);

    return Result.ok(documentId);
  });

export const addQaEntry = async (
  db: DB,
  businessId: BusinessId,
  entry: QaEntryText,
  fromSuggestion: KnowledgeGapSuggestionId | null = null
) =>
  await db.transaction(async (tx) => {
    await lockBusinessKnowledge(tx, businessId);

    if (fromSuggestion !== null) {
      const suggestion = await lockKnowledgeGapSuggestion(
        tx,
        businessId,
        fromSuggestion
      );

      if (suggestion.isErr()) {
        return Result.err(suggestion.error);
      }
    }

    const room = await charactersAfter(tx, businessId, {
      kind: "qa_entry",
      replacing: null,
      entry,
    });

    if (room.isErr()) {
      return Result.err(room.error);
    }

    await scheduleCheck(tx, businessId);

    const added = await insertQaEntry(tx, { ...entry, businessId });

    if (fromSuggestion !== null) {
      await answerKnowledgeGapSuggestion(tx, fromSuggestion, added.id);
    }

    return Result.ok(added);
  });

export const editQaEntry = async (
  db: DB,
  businessId: BusinessId,
  qaEntryId: QaEntryId,
  entry: QaEntryText
) =>
  await db.transaction(async (tx) => {
    await lockBusinessKnowledge(tx, businessId);

    if ((await findQaEntry(tx, businessId, qaEntryId)) === undefined) {
      return Result.err(qaEntryNotFound(qaEntryId));
    }

    const room = await charactersAfter(tx, businessId, {
      kind: "qa_entry",
      replacing: qaEntryId,
      entry,
    });

    if (room.isErr()) {
      return Result.err(room.error);
    }

    await scheduleCheck(tx, businessId);

    return Result.ok(await updateQaEntry(tx, businessId, qaEntryId, entry));
  });

export const removeQaEntry = async (
  db: DB,
  businessId: BusinessId,
  qaEntryId: QaEntryId
) =>
  await db.transaction(async (tx) => {
    await lockBusinessKnowledge(tx, businessId);

    if (!(await deleteQaEntry(tx, businessId, qaEntryId))) {
      return Result.err(qaEntryNotFound(qaEntryId));
    }

    await deleteWarningsAbout(tx, businessId, qaEntryId);
    await scheduleCheck(tx, businessId);

    return Result.ok(qaEntryId);
  });

const emptySource = (from: string) =>
  new KnowledgeSourceEmpty({ message: `No text was found in ${from}` });

export const importKnowledgeFromUrl = async (
  db: DB,
  http: ToolHttpClient,
  businessId: BusinessId,
  address: string,
  signal: AbortSignal
) => {
  const page = await fetchPage(
    http,
    address,
    AbortSignal.any([signal, AbortSignal.timeout(PAGE_TIMEOUT_MS)])
  );

  if (page.isErr()) {
    return Result.err(page.error);
  }

  const { title, body } = pageToMarkdown(page.value.html, page.value.url);

  if (body.length === 0) {
    return Result.err(emptySource(page.value.url.hostname));
  }

  return await addKnowledgeDocument(db, businessId, {
    title,
    body,
    origin: "url",
    sourceUrl: page.value.url.href,
  });
};

export const importKnowledgeFromFile = async (
  db: DB,
  businessId: BusinessId,
  file: File
) => {
  const kind = uploadKindOf(file.name);

  if (kind.isErr()) {
    return Result.err(kind.error);
  }

  const text = await fileToText(
    kind.value,
    new Uint8Array(await file.arrayBuffer())
  );

  if (text.isErr()) {
    return Result.err(text.error);
  }

  if (text.value.length === 0) {
    return Result.err(emptySource(file.name));
  }

  return await addKnowledgeDocument(db, businessId, {
    title: titleFromFileName(file.name),
    body: text.value,
    origin: "upload",
    fileName: file.name,
  });
};

export const getOnboarding = async (db: Executor, businessId: BusinessId) => {
  const document = await findOnboardingDocument(db, businessId);

  return {
    answers: document?.onboardingAnswers ?? {},
    knowledgeDocumentId: document?.id ?? null,
  };
};

export const saveOnboarding = async (
  db: DB,
  businessId: BusinessId,
  answers: OnboardingForm
) =>
  await db.transaction(async (tx) => {
    await lockBusinessKnowledge(tx, businessId);

    const current = await findOnboardingDocument(tx, businessId);
    const document = onboardingDocument(answers);

    const room = await charactersAfter(tx, businessId, {
      kind: "document",
      replacing: current?.id ?? null,
      body: document.body,
    });

    if (room.isErr()) {
      return Result.err(room.error);
    }

    await scheduleCheck(tx, businessId);

    return Result.ok(
      current === undefined
        ? await insertKnowledgeDocument(tx, {
            ...document,
            businessId,
            origin: "onboarding",
          })
        : await updateKnowledgeDocument(tx, businessId, current.id, document)
    );
  });
