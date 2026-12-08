import { isDefinedError, safe } from "@orpc/client";
import type { Result } from "better-result";
import { createRequestLogger } from "evlog";

import { CONNECTION_REFUSED_MESSAGE } from "./connection-refused.ts";
import { failureMessage } from "./failure-message.ts";
import type { ChannelUser, OperatorCallOptions } from "./operator-call.ts";
import type { DiscordRequestFailed } from "./queue-channel.ts";
import { STATUS_LABELS } from "./render.ts";
import { unreachable } from "./unreachable.ts";

export interface ClaimPress {
  threadId: string;
  operator: ChannelUser;
  acknowledge: () => Promise<Result<void, DiscordRequestFailed>>;
  answer: (text: string) => Promise<Result<void, DiscordRequestFailed>>;
}

type ClaimOutcome =
  | { kind: "claimed"; ticketNumber: string }
  | { kind: "already_claimed"; ticketNumber: string; ownerName: string }
  | {
      kind: "not_claimable";
      ticketNumber: string;
      status: keyof typeof STATUS_LABELS;
    }
  | { kind: "not_found" }
  | { kind: "connection_refused" }
  | { kind: "failed"; message: string };

const claimTicket = async (
  press: ClaimPress,
  options: OperatorCallOptions
): Promise<ClaimOutcome> => {
  const [error, claimed] = await safe(
    options.server.operatorChannel.claimTicket(
      { threadId: press.threadId, operator: press.operator },
      { signal: AbortSignal.timeout(options.timeoutMs) }
    )
  );

  if (error === null) {
    return { kind: "claimed", ticketNumber: claimed.ticketNumber };
  }

  if (!isDefinedError(error)) {
    return { kind: "failed", message: failureMessage.parse(error) };
  }

  switch (error.code) {
    case "TICKET_ALREADY_CLAIMED": {
      return { kind: "already_claimed", ...error.data };
    }

    case "TICKET_NOT_CLAIMABLE": {
      return { kind: "not_claimable", ...error.data };
    }

    case "TICKET_NOT_FOUND": {
      return { kind: "not_found" };
    }

    case "UNAUTHORIZED":
    case "FORBIDDEN": {
      return { kind: "connection_refused" };
    }

    default: {
      return unreachable(error);
    }
  }
};

const claimReply = (outcome: ClaimOutcome) => {
  switch (outcome.kind) {
    case "claimed": {
      return `${outcome.ticketNumber} is yours.`;
    }

    case "already_claimed": {
      return `${outcome.ticketNumber} is already claimed by ${outcome.ownerName}.`;
    }

    case "not_claimable": {
      return `${outcome.ticketNumber} is ${STATUS_LABELS[outcome.status]}, so it can't be claimed.`;
    }

    case "not_found": {
      return "This ticket no longer exists.";
    }

    case "connection_refused": {
      return "Tuntas didn't accept this bot's connection key, so nothing changed. Ask whoever runs Tuntas to check the Discord bot's settings.";
    }

    case "failed": {
      return "Couldn't reach Tuntas. Try again in a moment.";
    }

    default: {
      return unreachable(outcome);
    }
  }
};

export const answerClaim = async (
  press: ClaimPress,
  options: OperatorCallOptions
) => {
  const log = createRequestLogger({ operation: "ticket_claim" });
  log.set({
    thread: { id: press.threadId },
    operator: { id: press.operator.externalId },
  });

  using emitted = new DisposableStack();
  emitted.defer(() => {
    log.emit();
  });

  const acknowledged = await press.acknowledge();

  if (acknowledged.isErr()) {
    log.error(acknowledged.error.message);

    return;
  }

  const outcome = await claimTicket(press, options);
  log.set({ claim: { outcome: outcome.kind } });

  if (outcome.kind === "failed") {
    log.error(outcome.message);
  }

  if (outcome.kind === "connection_refused") {
    log.error(CONNECTION_REFUSED_MESSAGE);
  }

  const answered = await press.answer(claimReply(outcome));

  if (answered.isErr()) {
    log.error(answered.error.message);
  }
};
