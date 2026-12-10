import type { Ticket } from "@tuntas/contracts";

export type EscalationCategory = NonNullable<Ticket["escalationCategory"]>;

export const escalationCategoryLabels = {
  missing_knowledge: "Missing knowledge",
  needs_action: "Needs the team",
  asked_for_person: "Asked for a person",
  suspicious_request: "Suspicious request",
  ai_unavailable: "AI unavailable",
} as const satisfies Record<EscalationCategory, string>;
