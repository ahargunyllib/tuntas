import type { AgentRunSource, SelectKnowledgeDocument } from "@tuntas/db";

export const KNOWLEDGE_LIMIT = 100_000;

type KnowledgeText = Pick<SelectKnowledgeDocument, "body">;

export type LabelledDocument = Pick<
  SelectKnowledgeDocument,
  "id" | "title" | "body"
> & { ref: string };

export interface Knowledge {
  documents: LabelledDocument[];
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

export const knowledgeCharacters = (texts: KnowledgeText[]) =>
  texts.reduce((sum, { body }) => sum + body.length, 0);

export const exceedsKnowledgeLimit = (characters: number) =>
  characters > KNOWLEDGE_LIMIT;

export const labelKnowledge = (
  documents: Pick<SelectKnowledgeDocument, "id" | "title" | "body">[]
): Knowledge => ({
  documents: documents.map((document, index) => ({
    ...document,
    ref: `D${String(index + 1)}`,
  })),
});

const attribute = (value: string) => value.replaceAll('"', "'");

export const renderKnowledge = ({ documents }: Knowledge) =>
  documents.length === 0
    ? "<knowledge>\n(The business has no knowledge yet.)\n</knowledge>"
    : [
        "<knowledge>",
        ...documents.map(
          ({ ref, title, body }) =>
            `<document ref="${ref}" title="${attribute(title)}">\n${body}\n</document>`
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

export const resolveSources = (
  knowledge: Knowledge,
  cited: CitedSource[]
): AgentRunSource[] => {
  const byRef = new Map(
    knowledge.documents.map((document) => [comparable(document.ref), document])
  );

  const seen = new Set<string>();

  return cited.flatMap(({ ref, section }) => {
    const document = byRef.get(comparable(ref));

    if (document === undefined) {
      return [];
    }

    const heading = matchingSection(document, section);
    const key = JSON.stringify([document.id, heading]);

    if (seen.has(key)) {
      return [];
    }

    seen.add(key);

    return [
      {
        kind: "knowledge_document",
        knowledgeDocumentId: document.id,
        title: document.title,
        section: heading,
      },
    ];
  });
};
