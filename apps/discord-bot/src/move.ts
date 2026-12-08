import { isDefinedError, safe } from "@orpc/client";
import type { OperatorMove } from "@tuntas/contracts";

import { answerButtonPress, pressFailureAnswer } from "./button-press.ts";
import type { ButtonPress, PressAnswer, PressFailure } from "./button-press.ts";
import { failureMessage } from "./failure-message.ts";
import type { OperatorCallOptions } from "./operator-call.ts";
import { STATUS_LABELS } from "./render.ts";
import { unreachable } from "./unreachable.ts";

export interface MovePress extends ButtonPress {
  move: OperatorMove;
}

type MoveOutcome =
  | {
      kind: "moved";
      ticketNumber: string;
      status: keyof typeof STATUS_LABELS;
    }
  | {
      kind: "not_in_progress";
      ticketNumber: string;
      status: keyof typeof STATUS_LABELS;
    }
  | { kind: "owned_by_another"; ticketNumber: string; ownerName: string }
  | PressFailure;

const moveTicket = async (
  press: MovePress,
  options: OperatorCallOptions
): Promise<MoveOutcome> => {
  const [error, moved] = await safe(
    options.server.operatorChannel.moveTicket(
      { threadId: press.threadId, operator: press.operator, move: press.move },
      { signal: AbortSignal.timeout(options.timeoutMs) }
    )
  );

  if (error === null) {
    return { kind: "moved", ...moved };
  }

  if (!isDefinedError(error)) {
    return { kind: "failed", message: failureMessage.parse(error) };
  }

  switch (error.code) {
    case "TICKET_NOT_IN_PROGRESS": {
      return { kind: "not_in_progress", ...error.data };
    }

    case "TICKET_OWNED_BY_ANOTHER_OPERATOR": {
      return { kind: "owned_by_another", ...error.data };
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

const movedReply = (ticketNumber: string, status: keyof typeof STATUS_LABELS) =>
  status === "open"
    ? `${ticketNumber} is back in the queue for anyone to claim.`
    : `${ticketNumber} is now ${STATUS_LABELS[status]}.`;

const moveAnswer = (outcome: MoveOutcome): PressAnswer => {
  switch (outcome.kind) {
    case "moved": {
      return {
        outcome: outcome.kind,
        reply: movedReply(outcome.ticketNumber, outcome.status),
      };
    }

    case "not_in_progress": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is ${STATUS_LABELS[outcome.status]}, so nothing changed.`,
      };
    }

    case "owned_by_another": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} belongs to ${outcome.ownerName}. Only its owner can change it.`,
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

export const answerMove = async (
  press: MovePress,
  options: OperatorCallOptions
) => {
  await answerButtonPress(press, `ticket_${press.move}`, async () =>
    moveAnswer(await moveTicket(press, options))
  );
};
