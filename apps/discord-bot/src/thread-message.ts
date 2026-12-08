import { isDefinedError, safe } from "@orpc/client";
import type { Result } from "better-result";
import { createRequestLogger } from "evlog";

import { CONNECTION_REFUSED_MESSAGE } from "./connection-refused.ts";
import { failureMessage } from "./failure-message.ts";
import type { ChannelUser, OperatorCallOptions } from "./operator-call.ts";
import type { DiscordRequestFailed } from "./queue-channel.ts";

export interface ThreadMessage {
  threadId: string;
  operator: ChannelUser;
  message: { externalId: string; text: string; sentAt: string };
  react: (emoji: string) => Promise<Result<void, DiscordRequestFailed>>;
}

type ForwardOutcome =
  | { kind: "sent_to_customer" }
  | { kind: "internal_note" }
  | { kind: "not_a_ticket" }
  | { kind: "failed"; message: string };

const CONNECTION_REFUSED: ForwardOutcome = {
  kind: "failed",
  message: CONNECTION_REFUSED_MESSAGE,
};

export const SENT_TO_CUSTOMER_REACTION = "📨";
export const INTERNAL_NOTE_REACTION = "📝";
export const NOT_DELIVERED_REACTION = "⚠️";

const postMessage = async (
  threadMessage: ThreadMessage,
  options: OperatorCallOptions
): Promise<ForwardOutcome> => {
  const [error, posted] = await safe(
    options.server.operatorChannel.postMessage(
      {
        threadId: threadMessage.threadId,
        operator: threadMessage.operator,
        message: threadMessage.message,
      },
      { signal: AbortSignal.timeout(options.timeoutMs) }
    )
  );

  if (error === null) {
    return { kind: posted.visibility };
  }

  if (isDefinedError(error)) {
    return error.code === "TICKET_NOT_FOUND"
      ? { kind: "not_a_ticket" }
      : CONNECTION_REFUSED;
  }

  return { kind: "failed", message: failureMessage.parse(error) };
};

const REACTIONS: Record<ForwardOutcome["kind"], string | null> = {
  sent_to_customer: SENT_TO_CUSTOMER_REACTION,
  internal_note: INTERNAL_NOTE_REACTION,
  failed: NOT_DELIVERED_REACTION,
  not_a_ticket: null,
};

export const forwardThreadMessage = async (
  threadMessage: ThreadMessage,
  options: OperatorCallOptions
) => {
  const log = createRequestLogger({ operation: "thread_message" });
  log.set({
    thread: { id: threadMessage.threadId },
    message: { id: threadMessage.message.externalId },
    operator: { id: threadMessage.operator.externalId },
  });

  using emitted = new DisposableStack();
  emitted.defer(() => {
    log.emit();
  });

  const outcome = await postMessage(threadMessage, options);
  log.set({ forward: { outcome: outcome.kind } });

  if (outcome.kind === "failed") {
    log.error(outcome.message);
  }

  const reaction = REACTIONS[outcome.kind];

  if (reaction === null) {
    return;
  }

  const reacted = await threadMessage.react(reaction);

  if (reacted.isErr()) {
    log.warn(reacted.error.message);
  }
};
