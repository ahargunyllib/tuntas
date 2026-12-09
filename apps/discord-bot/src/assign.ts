import { isDefinedError, safe } from "@orpc/client";

import { answerButtonPress, pressFailureAnswer } from "./button-press.ts";
import type { ButtonPress, PressAnswer, PressFailure } from "./button-press.ts";
import { failureMessage } from "./failure-message.ts";
import type { ChannelUser, OperatorCallOptions } from "./operator-call.ts";
import { STATUS_LABELS } from "./render.ts";
import { unreachable } from "./unreachable.ts";

export interface AssignPress extends ButtonPress {
  assignee: ChannelUser & { isBot: boolean };
}

type AssignOutcome =
  | { kind: "assignee_is_bot" }
  | {
      kind: "assigned" | "unchanged";
      ticketNumber: string;
      ownerName: string;
    }
  | {
      kind: "not_in_queue";
      ticketNumber: string;
      status: keyof typeof STATUS_LABELS;
    }
  | { kind: "owned_by_another"; ticketNumber: string; ownerName: string }
  | PressFailure;

const assignTicket = async (
  { threadId, operator, assignee }: AssignPress,
  options: OperatorCallOptions
): Promise<AssignOutcome> => {
  if (assignee.isBot) {
    return { kind: "assignee_is_bot" };
  }

  const [error, assigned] = await safe(
    options.server.operatorChannel.assignTicket(
      {
        threadId,
        operator,
        assignee: {
          externalId: assignee.externalId,
          displayName: assignee.displayName,
        },
      },
      { signal: AbortSignal.timeout(options.timeoutMs) }
    )
  );

  if (error === null) {
    return {
      kind: assigned.changed ? "assigned" : "unchanged",
      ticketNumber: assigned.ticketNumber,
      ownerName: assigned.ownerName,
    };
  }

  if (!isDefinedError(error)) {
    return { kind: "failed", message: failureMessage.parse(error) };
  }

  switch (error.code) {
    case "TICKET_NOT_IN_QUEUE": {
      return { kind: "not_in_queue", ...error.data };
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

const assignAnswer = (outcome: AssignOutcome): PressAnswer => {
  switch (outcome.kind) {
    case "assignee_is_bot": {
      return {
        outcome: outcome.kind,
        reply: "Pick a person, not a bot. Nothing changed.",
      };
    }

    case "assigned": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} now belongs to ${outcome.ownerName}.`,
      };
    }

    case "unchanged": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} already belongs to ${outcome.ownerName}.`,
      };
    }

    case "not_in_queue": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is ${STATUS_LABELS[outcome.status]}, so it can't be assigned.`,
      };
    }

    case "owned_by_another": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} belongs to ${outcome.ownerName}. Only its owner can hand it to someone else.`,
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

export const answerAssign = async (
  press: AssignPress,
  options: OperatorCallOptions
) => {
  await answerButtonPress(press, "ticket_assign", async () =>
    assignAnswer(await assignTicket(press, options))
  );
};
