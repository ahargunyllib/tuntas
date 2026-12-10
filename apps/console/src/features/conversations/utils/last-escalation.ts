import type { ConversationMessage } from "@tuntas/contracts";

export const lastEscalationId = (messages: readonly ConversationMessage[]) =>
  messages.findLast(
    (message) =>
      message.author === "ai" && message.agentRun.decision === "escalate"
  )?.messageId ?? null;
