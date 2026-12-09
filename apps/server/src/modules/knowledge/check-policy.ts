import { KNOWLEDGE_WARNING_KINDS } from "@tuntas/db";
import type {
  KnowledgeWarningSource,
  SelectKnowledgeWarning,
} from "@tuntas/db";
import { z } from "zod";

import type { Knowledge } from "./policy.ts";

export const KNOWLEDGE_CHECK_DELAY_MS = 60_000;

export const KNOWLEDGE_CHECK_TIMEOUT_MS = 120_000;

export const KNOWLEDGE_CHECK_RETRY_DELAYS_MS = [60_000, 300_000];

export const MAX_KNOWLEDGE_WARNINGS = 20;

const PASSAGE_LIMIT = 500;

const REASON_LIMIT = 500;

export const modelWarningsSchema = z.object({
  warnings: z
    .array(
      z.object({
        kind: z
          .enum(KNOWLEDGE_WARNING_KINDS)
          .describe(
            "conflict when two places disagree, outdated when the text is tied to a time that has passed, unclear when the text is too vague to answer from"
          ),
        refs: z
          .array(z.string())
          .describe(
            "The refs of every document or Q&A entry involved, such as D1 or Q2"
          ),
        passage: z
          .string()
          .describe("The words from the knowledge that cause the problem"),
        reason: z
          .string()
          .describe(
            "One plain sentence for the business admin: what is wrong and what to fix"
          ),
      })
    )
    .describe("Every problem found; empty when there are none"),
});

const nonEmptyText = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .transform((text) => text.slice(0, limit));

export const knowledgeWarningsSchema = z.object({
  warnings: z.array(
    z.object({
      kind: z.enum(KNOWLEDGE_WARNING_KINDS),
      refs: z.array(z.string().trim()),
      passage: nonEmptyText(PASSAGE_LIMIT),
      reason: nonEmptyText(REASON_LIMIT),
    })
  ),
});

export type ModelWarning = z.infer<
  typeof knowledgeWarningsSchema
>["warnings"][number];

export interface FoundWarning {
  kind: ModelWarning["kind"];
  sources: KnowledgeWarningSource[];
  passage: string;
  reason: string;
}

export const sourceIdOf = (source: KnowledgeWarningSource) =>
  source.kind === "knowledge_document"
    ? source.knowledgeDocumentId
    : source.qaEntryId;

const resolveRef = (
  knowledge: Knowledge,
  ref: string
): KnowledgeWarningSource | null => {
  const label = ref.toUpperCase();

  const document = knowledge.documents.find(
    (candidate) => candidate.ref === label
  );

  if (document !== undefined) {
    return {
      kind: "knowledge_document",
      knowledgeDocumentId: document.id,
      title: document.title,
    };
  }

  const entry = knowledge.qaEntries.find(
    (candidate) => candidate.ref === label
  );

  return entry === undefined
    ? null
    : { kind: "qa_entry", qaEntryId: entry.id, question: entry.question };
};

const warningKey = ({
  kind,
  sources,
}: Pick<FoundWarning, "kind" | "sources">) =>
  [kind, ...sources.map(sourceIdOf).toSorted()].join(" ");

export const resolveWarnings = (
  knowledge: Knowledge,
  warnings: ModelWarning[]
): FoundWarning[] => {
  const seen = new Set<string>();

  return warnings.flatMap(({ kind, refs, passage, reason }) => {
    const sources = [
      ...new Map(
        refs
          .map((ref) => resolveRef(knowledge, ref))
          .filter((source) => source !== null)
          .map((source) => [sourceIdOf(source), source] as const)
      ).values(),
    ];

    const key = `${warningKey({ kind, sources })} ${passage}`;

    if (sources.length === 0 || seen.has(key)) {
      return [];
    }

    seen.add(key);

    return [{ kind, sources, passage, reason }];
  });
};

export const keptDismissals = <
  Warning extends Pick<SelectKnowledgeWarning, "sources" | "dismissedAt">,
>(
  dismissed: Warning[],
  updatedAt: ReadonlyMap<string, Date>
) =>
  dismissed.filter(({ sources, dismissedAt }) =>
    sources.every((source) => {
      const changedAt = updatedAt.get(sourceIdOf(source));

      return (
        changedAt !== undefined &&
        dismissedAt !== null &&
        changedAt <= dismissedAt
      );
    })
  );

export const warningsToRaise = (
  found: FoundWarning[],
  kept: Pick<FoundWarning, "kind" | "sources">[],
  updatedAt: ReadonlyMap<string, Date>
) => {
  const dismissedKeys = new Set(kept.map(warningKey));

  return found
    .filter(({ sources }) =>
      sources.every((source) => updatedAt.has(sourceIdOf(source)))
    )
    .filter((warning) => !dismissedKeys.has(warningKey(warning)))
    .slice(0, MAX_KNOWLEDGE_WARNINGS);
};

export const nextCheckDelayMs = (
  retryDelaysMs: readonly number[],
  attempts: number
) => retryDelaysMs[attempts - 1] ?? null;
