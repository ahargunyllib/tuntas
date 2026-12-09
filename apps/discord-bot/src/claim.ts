import { isDefinedError, safe } from "@orpc/client";

import { answerButtonPress, pressFailureAnswer } from "./button-press.ts";
import type { ButtonPress, PressAnswer, PressFailure } from "./button-press.ts";
import { failureMessage } from "./failure-message.ts";
import type { OperatorCallOptions } from "./operator-call.ts";
import { STATUS_LABELS } from "./render.ts";
import { unreachable } from "./unreachable.ts";

type ClaimOutcome =
  | { kind: "claimed"; ticketNumber: string }
  | { kind: "already_claimed"; ticketNumber: string; ownerName: string }
  | {
      kind: "not_claimable";
      ticketNumber: string;
      status: keyof typeof STATUS_LABELS;
    }
  | PressFailure;

const claimTicket = async (
  press: ButtonPress,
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

const claimAnswer = (outcome: ClaimOutcome): PressAnswer => {
  switch (outcome.kind) {
    case "claimed": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is yours.`,
      };
    }

    case "already_claimed": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is already claimed by ${outcome.ownerName}.`,
      };
    }

    case "not_claimable": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is ${STATUS_LABELS[outcome.status]}, so it can't be claimed.`,
      };
    }

    case "not_found":
    case "connection_refused":
    case "failed": {
      return pressFailureAnswer(outcome);
    }

    default: {
      return unreachable(outcome);
    }
  }
};

export const answerClaim = async (
  press: ButtonPress,
  options: OperatorCallOptions
) => {
  await answerButtonPress(press, "ticket_claim", async () =>
    claimAnswer(await claimTicket(press, options))
  );
};
