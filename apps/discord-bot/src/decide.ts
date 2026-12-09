import { isDefinedError, safe } from "@orpc/client";
import type { ApprovalDecision } from "@tuntas/contracts";

import { answerButtonPress, pressFailureAnswer } from "./button-press.ts";
import type { ButtonPress, PressAnswer, PressFailure } from "./button-press.ts";
import { failureMessage } from "./failure-message.ts";
import type { OperatorCallOptions } from "./operator-call.ts";
import { STATUS_LABELS } from "./render.ts";
import { unreachable } from "./unreachable.ts";

export const APPROVAL_CALL_TIMEOUT_MS = 20_000;

export interface DecisionPress extends ButtonPress {
  decision: ApprovalDecision;
}

type DecisionOutcome =
  | {
      kind: "approved";
      ticketNumber: string;
      tool: string;
      callOutcome: "succeeded" | "failed";
    }
  | { kind: "rejected"; ticketNumber: string; tool: string }
  | { kind: "no_approval"; ticketNumber: string }
  | {
      kind: "already_decided";
      ticketNumber: string;
      status: "approved" | "rejected";
      deciderName: string;
    }
  | {
      kind: "not_in_progress";
      ticketNumber: string;
      status: keyof typeof STATUS_LABELS;
    }
  | { kind: "owned_by_another"; ticketNumber: string; ownerName: string }
  | PressFailure;

const decideApproval = async (
  press: DecisionPress,
  options: OperatorCallOptions
): Promise<DecisionOutcome> => {
  const [error, decided] = await safe(
    options.server.operatorChannel.decideApproval(
      {
        threadId: press.threadId,
        operator: press.operator,
        decision: press.decision,
      },
      {
        signal: AbortSignal.timeout(
          Math.max(options.timeoutMs, APPROVAL_CALL_TIMEOUT_MS)
        ),
      }
    )
  );

  if (error === null) {
    return decided.status === "approved"
      ? {
          kind: "approved",
          ticketNumber: decided.ticketNumber,
          tool: decided.tool,
          callOutcome: decided.callOutcome,
        }
      : {
          kind: "rejected",
          ticketNumber: decided.ticketNumber,
          tool: decided.tool,
        };
  }

  if (!isDefinedError(error)) {
    return { kind: "failed", message: failureMessage.parse(error) };
  }

  switch (error.code) {
    case "APPROVAL_NOT_FOUND": {
      return { kind: "no_approval", ...error.data };
    }

    case "APPROVAL_ALREADY_DECIDED": {
      return { kind: "already_decided", ...error.data };
    }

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

const decisionAnswer = (outcome: DecisionOutcome): PressAnswer => {
  switch (outcome.kind) {
    case "approved": {
      return {
        outcome: `${outcome.kind}_${outcome.callOutcome}`,
        reply:
          outcome.callOutcome === "succeeded"
            ? `Approved. ${outcome.tool} ran for ${outcome.ticketNumber}. Tell the customer the result.`
            : `Approved, but ${outcome.tool} failed for ${outcome.ticketNumber}. The thread has the error. Handle it with the customer.`,
      };
    }

    case "rejected": {
      return {
        outcome: outcome.kind,
        reply: `Rejected. ${outcome.tool} wasn't called for ${outcome.ticketNumber}. Tell the customer.`,
      };
    }

    case "no_approval": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} has no action waiting for approval.`,
      };
    }

    case "already_decided": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.deciderName} already ${outcome.status} the action on ${outcome.ticketNumber}.`,
      };
    }

    case "not_in_progress": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} is ${STATUS_LABELS[outcome.status]}. Claim it first to approve or reject its action.`,
      };
    }

    case "owned_by_another": {
      return {
        outcome: outcome.kind,
        reply: `${outcome.ticketNumber} belongs to ${outcome.ownerName}. Only its owner approves or rejects its action.`,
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

export const answerDecision = async (
  press: DecisionPress,
  options: OperatorCallOptions
) => {
  await answerButtonPress(press, `approval_${press.decision}`, async () =>
    decisionAnswer(await decideApproval(press, options))
  );
};
