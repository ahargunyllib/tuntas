import type { ConversationOutcome } from "@tuntas/contracts";

export interface ConversationFilter {
  outcome: ConversationOutcome | null;
  customerName: string | null;
}
