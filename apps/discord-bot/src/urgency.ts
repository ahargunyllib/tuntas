import { isDefinedError, safe } from "@orpc/client";
import type { TicketUrgency } from "@tuntas/contracts";

import { answerButtonPress, pressFailureAnswer } from "./button-press.ts";
import type { ButtonPress, PressAnswer, PressFailure } from "./button-press.ts";
import { failureMessage } from "./failure-message.ts";
import type { OperatorCallOptions } from "./operator-call.ts";
import { STATUS_LABELS, URGENCY_LABELS } from "./render.ts";
import { unreachable } from "./unreachable.ts";

export interface UrgencyPress extends ButtonPress {
  urgency: TicketUrgency;
}

type UrgencyOutcome =
  | {
      kind: "changed" | "unchanged";
      ticketNumber: string;
      urgency: TicketUrgency;
    }
  | {
      kind: "not_in_queue";
      ticketNumber: string;
      status: keyof typeof STATUS_LABELS;
    }
  | PressFailure;

const setTicketUrgency = async (
  press: UrgencyPress,
  options: OperatorCallOptions
): Promise<UrgencyOutcome> => {
  const [error, set] = await safe(
    options.server.operatorChannel.setTicketUrgency(
      {
        threadId: press.threadId,
        operator: press.operator,
        urgency: press.urgency,
      },
      { signal: AbortSignal.timeout(options.timeoutMs) }
    )
  );

  if (error === null) {
    return {
      kind: set.changed ? "changed" : "unchanged",
      ticketNumber: set.ticketNumber,
      urgency: set.urgency,
    };
  }

  if (!isDefinedError(error)) {
    return { kind: "failed", message: failureMessage.parse(error) };
  }

  switch (error.code) {
    case "TICKET_NOT_IN_QUEUE": {
      return { kind: "not_in_queue", ...error.data };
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

const urgencyAnswer = (outcome: UrgencyOutcome): PressAnswer => {
  switch (outcome.kind) {
    case "changed": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is now ${URGENCY_LABELS[outcome.urgency]} urgency.`,
      };
    }

    case "unchanged": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is already ${URGENCY_LABELS[outcome.urgency]} urgency.`,
      };
    }

    case "not_in_queue": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is ${STATUS_LABELS[outcome.status]}, so its urgency can't change.`,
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

export const answerUrgencyChange = async (
  press: UrgencyPress,
  options: OperatorCallOptions
) => {
  await answerButtonPress(press, "ticket_urgency", async () =>
    urgencyAnswer(await setTicketUrgency(press, options))
  );
};
