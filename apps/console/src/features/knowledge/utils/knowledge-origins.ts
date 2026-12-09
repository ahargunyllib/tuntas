import type { KnowledgeDocumentSummary } from "@tuntas/contracts";

export const KNOWLEDGE_ORIGIN_TITLES = {
  manual: "Written here",
} as const satisfies Record<KnowledgeDocumentSummary["origin"], string>;
