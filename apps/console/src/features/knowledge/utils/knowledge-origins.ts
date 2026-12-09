import type { KnowledgeDocumentSummary } from "@tuntas/contracts";

export const KNOWLEDGE_ORIGIN_TITLES = {
  manual: "Written here",
  url: "Website",
  upload: "Uploaded file",
  onboarding: "Guided onboarding",
} as const satisfies Record<KnowledgeDocumentSummary["origin"], string>;
