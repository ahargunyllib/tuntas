import type { ConversationFilter } from "../types/conversation-filter";

const conversationsWith = {
  ai_answered: "conversations answered by AI",
  escalated: "escalated conversations",
  abandoned: "abandoned conversations",
} as const;

export const noMatches = ({ outcome, customerName }: ConversationFilter) => {
  const conversations =
    outcome === null ? "conversations" : conversationsWith[outcome];

  return customerName === null
    ? `No ${conversations} yet.`
    : `No ${conversations} match “${customerName}”.`;
};
