import type { ConversationMessage } from "@tuntas/contracts";

export const questionBefore = (
  messages: readonly ConversationMessage[],
  messageId: string
) => {
  const index = messages.findIndex(
    (message) => message.messageId === messageId
  );

  const asked = messages
    .slice(0, Math.max(index, 0))
    .filter((message) => message.author !== "system");

  const lastAnswer = asked.findLastIndex(
    (message) => message.author !== "customer"
  );

  return asked
    .slice(lastAnswer + 1)
    .map((message) => message.body)
    .join(" ");
};
