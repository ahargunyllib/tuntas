import type {
  KnowledgeCheck,
  KnowledgeWarning,
  KnowledgeWarningSource,
} from "@tuntas/contracts";

export const KNOWLEDGE_WARNING_KIND_TITLES = {
  conflict: "Conflict",
  outdated: "Outdated",
  unclear: "Unclear",
} as const satisfies Record<KnowledgeWarning["kind"], string>;

export const CHECK_POLL_MS = 5000;

export const isChecking = (check: KnowledgeCheck | null) =>
  check?.status === "pending" || check?.status === "running";

export const sourceIdOf = (source: KnowledgeWarningSource) =>
  source.kind === "knowledge_document"
    ? source.knowledgeDocumentId
    : source.qaEntryId;

export const warningsAbout = (warnings: KnowledgeWarning[], sourceId: string) =>
  warnings.filter(({ sources }) =>
    sources.some((source) => sourceIdOf(source) === sourceId)
  );

export const warningCounts = (warnings: KnowledgeWarning[]) => {
  const counts = new Map<string, number>();

  for (const { sources } of warnings) {
    for (const source of sources) {
      const id = sourceIdOf(source);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  return counts;
};

export const warningCountLabel = (count: number) =>
  count === 1 ? "1 warning" : `${String(count)} warnings`;
