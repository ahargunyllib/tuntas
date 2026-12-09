import type { CONVERSATION_OUTCOMES } from "@tuntas/db";

type ConversationOutcome = (typeof CONVERSATION_OUTCOMES)[number];

export interface IdleConversationFacts {
  hasTicket: boolean;
  lastAgentRunReplied: boolean;
  customerMessageAfterLastAgentRun: boolean;
}

export const outcomeAfterIdleTime = (
  facts: IdleConversationFacts
): ConversationOutcome => {
  if (facts.hasTicket) {
    return "escalated";
  }

  return facts.lastAgentRunReplied && !facts.customerMessageAfterLastAgentRun
    ? "ai_answered"
    : "abandoned";
};

export const asksForRating = (outcome: ConversationOutcome) =>
  outcome !== "abandoned";
