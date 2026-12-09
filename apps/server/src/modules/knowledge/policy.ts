import type {
  AgentRunSource,
  SelectKnowledgeDocument,
  SelectQaEntry,
} from "@tuntas/db";

export const KNOWLEDGE_LIMIT = 100_000;

type DocumentText = Pick<SelectKnowledgeDocument, "id" | "title" | "body">;

type QaEntryText = Pick<SelectQaEntry, "id" | "question" | "answer">;

export type LabelledDocument = DocumentText & { ref: string };

export type LabelledQaEntry = QaEntryText & { ref: string };

export interface Knowledge {
  documents: LabelledDocument[];
  qaEntries: LabelledQaEntry[];
}

export interface CitedSource {
  ref: string;
  section: string | null;
}

const headingLine = /^#{1,6}[ \t]+(?<title>.+?)[ \t#]*$/gmu;

const leadingHashes = /^#+\s*/u;

export const sectionsOf = (body: string) =>
  Array.from(body.matchAll(headingLine), (match) => match.groups?.title ?? "")
    .map((title) => title.trim())
    .filter((title) => title.length > 0);

export const qaEntryCharacters = ({
  question,
  answer,
}: Pick<SelectQaEntry, "question" | "answer">) =>
  question.length + answer.length;

export const knowledgeCharacters = (
  documents: Pick<SelectKnowledgeDocument, "body">[],
  qaEntries: Pick<SelectQaEntry, "question" | "answer">[]
) =>
  documents.reduce((sum, { body }) => sum + body.length, 0) +
  qaEntries.reduce((sum, entry) => sum + qaEntryCharacters(entry), 0);

export const exceedsKnowledgeLimit = (characters: number) =>
  characters > KNOWLEDGE_LIMIT;

export const labelKnowledge = (
  documents: DocumentText[],
  qaEntries: QaEntryText[] = []
): Knowledge => ({
  documents: documents.map((document, index) => ({
    ...document,
    ref: `D${String(index + 1)}`,
  })),
  qaEntries: qaEntries.map((entry, index) => ({
    ...entry,
    ref: `Q${String(index + 1)}`,
  })),
});

const attribute = (value: string) => value.replaceAll('"', "'");

export const renderKnowledge = ({ documents, qaEntries }: Knowledge) =>
  documents.length === 0 && qaEntries.length === 0
    ? "<knowledge>\n(The business has no knowledge yet.)\n</knowledge>"
    : [
        "<knowledge>",
        ...documents.map(
          ({ ref, title, body }) =>
            `<document ref="${ref}" title="${attribute(title)}">\n${body}\n</document>`
        ),
        ...qaEntries.map(
          ({ ref, question, answer }) =>
            `<qa_entry ref="${ref}">\nQuestion: ${question}\nAnswer: ${answer}\n</qa_entry>`
        ),
        "</knowledge>",
      ].join("\n");

const comparable = (text: string) =>
  text.replace(leadingHashes, "").trim().toLowerCase();

const matchingSection = (document: LabelledDocument, section: string | null) =>
  section === null
    ? null
    : (sectionsOf(document.body).find(
        (heading) => comparable(heading) === comparable(section)
      ) ?? null);

const resolveOne = (
  knowledge: Knowledge,
  { ref, section }: CitedSource
): AgentRunSource | null => {
  const label = comparable(ref);

  const document = knowledge.documents.find(
    (candidate) => comparable(candidate.ref) === label
  );

  if (document !== undefined) {
    return {
      kind: "knowledge_document",
      knowledgeDocumentId: document.id,
      title: document.title,
      section: matchingSection(document, section),
    };
  }

  const entry = knowledge.qaEntries.find(
    (candidate) => comparable(candidate.ref) === label
  );

  return entry === undefined
    ? null
    : { kind: "qa_entry", qaEntryId: entry.id, question: entry.question };
};

export const resolveSources = (
  knowledge: Knowledge,
  cited: CitedSource[]
): AgentRunSource[] => {
  const seen = new Set<string>();

  return cited.flatMap((source) => {
    const resolved = resolveOne(knowledge, source);

    if (resolved === null) {
      return [];
    }

    const key = JSON.stringify(resolved);

    if (seen.has(key)) {
      return [];
    }

    seen.add(key);

    return [resolved];
  });
};
