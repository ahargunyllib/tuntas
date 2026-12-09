import { os } from "../../orpc.ts";
import { operatorConnection } from "../channel-connections/middleware.ts";
import {
  assignTicket,
  changeTicketUrgency,
  claimTicket,
  decideApproval,
  moveTicket,
  postOperatorMessage,
} from "./service.ts";

export const operatorChannelRouter = {
  claimTicket: os.operatorChannel.claimTicket
    .use(operatorConnection)
    .handler(async ({ context, input, errors }) => {
      const claimed = await claimTicket(
        context.db,
        context.connection,
        input.threadId,
        input.operator
      );

      if (claimed.isErr()) {
        throw claimed.error.match({
          TicketNotFound: () => errors.TICKET_NOT_FOUND(),
          TicketAlreadyClaimed: ({ ticketNumber, ownerName }) =>
            errors.TICKET_ALREADY_CLAIMED({
              data: { ticketNumber, ownerName },
            }),
          TicketNotClaimable: ({ ticketNumber, status }) =>
            errors.TICKET_NOT_CLAIMABLE({ data: { ticketNumber, status } }),
        });
      }

      const { value } = claimed;
      context.log.set({
        ticket: { id: value.ticketId },
        claim: { status: value.status },
      });

      if (value.status === "claimed") {
        context.log.set({ operator: { id: value.operatorId } });
        context.outboxRelay.notify(context.connection);
      }

      return { ticketNumber: value.ticketNumber };
    }),
  moveTicket: os.operatorChannel.moveTicket
    .use(operatorConnection)
    .handler(async ({ context, input, errors }) => {
      context.log.set({ move: { kind: input.move } });

      const moved = await moveTicket(
        context.db,
        context.connection,
        input.threadId,
        input.operator,
        input.move
      );

      if (moved.isErr()) {
        throw moved.error.match({
          TicketNotFound: () => errors.TICKET_NOT_FOUND(),
          TicketNotInProgress: ({ ticketNumber, status }) =>
            errors.TICKET_NOT_IN_PROGRESS({ data: { ticketNumber, status } }),
          TicketOwnedByAnotherOperator: ({ ticketNumber, ownerName }) =>
            errors.TICKET_OWNED_BY_ANOTHER_OPERATOR({
              data: { ticketNumber, ownerName },
            }),
        });
      }

      const { value } = moved;
      context.log.set({
        ticket: { id: value.ticketId },
        operator: { id: value.operatorId },
        move: { status: value.status },
      });
      context.outboxRelay.notify(context.connection);

      return { ticketNumber: value.ticketNumber, status: value.status };
    }),
  decideApproval: os.operatorChannel.decideApproval
    .use(operatorConnection)
    .handler(async ({ context, input, errors }) => {
      context.log.set({ approval: { decision: input.decision } });

      const decided = await decideApproval(
        context.db,
        context.tools,
        context.connection,
        input.threadId,
        input.operator,
        input.decision
      );

      if (decided.isErr()) {
        throw decided.error.match({
          TicketNotFound: () => errors.TICKET_NOT_FOUND(),
          ApprovalNotFound: ({ ticketNumber }) =>
            errors.APPROVAL_NOT_FOUND({ data: { ticketNumber } }),
          ApprovalAlreadyDecided: ({ ticketNumber, status, deciderName }) =>
            errors.APPROVAL_ALREADY_DECIDED({
              data: { ticketNumber, status, deciderName },
            }),
          TicketNotInProgress: ({ ticketNumber, status }) =>
            errors.TICKET_NOT_IN_PROGRESS({ data: { ticketNumber, status } }),
          TicketOwnedByAnotherOperator: ({ ticketNumber, ownerName }) =>
            errors.TICKET_OWNED_BY_ANOTHER_OPERATOR({
              data: { ticketNumber, ownerName },
            }),
        });
      }

      const { value } = decided;
      context.log.set({
        ticket: { id: value.ticketId },
        operator: { id: value.operatorId },
        approval: {
          id: value.approvalId,
          tool: value.tool,
          status: value.status,
        },
      });

      if (value.status === "approved") {
        context.log.set({ approval: { callOutcome: value.callOutcome } });
      }

      context.outboxRelay.notify(context.connection);

      return value.status === "approved"
        ? {
            ticketNumber: value.ticketNumber,
            status: value.status,
            tool: value.tool,
            callOutcome: value.callOutcome,
          }
        : {
            ticketNumber: value.ticketNumber,
            status: value.status,
            tool: value.tool,
          };
    }),
  assignTicket: os.operatorChannel.assignTicket
    .use(operatorConnection)
    .handler(async ({ context, input, errors }) => {
      const assigned = await assignTicket(
        context.db,
        context.connection,
        input.threadId,
        input.operator,
        input.assignee
      );

      if (assigned.isErr()) {
        throw assigned.error.match({
          TicketNotFound: () => errors.TICKET_NOT_FOUND(),
          TicketNotInQueue: ({ ticketNumber, status }) =>
            errors.TICKET_NOT_IN_QUEUE({ data: { ticketNumber, status } }),
          TicketOwnedByAnotherOperator: ({ ticketNumber, ownerName }) =>
            errors.TICKET_OWNED_BY_ANOTHER_OPERATOR({
              data: { ticketNumber, ownerName },
            }),
        });
      }

      const { value } = assigned;
      context.log.set({
        ticket: { id: value.ticketId },
        assign: { changed: value.changed },
      });

      if (value.changed) {
        context.log.set({
          operator: { id: value.operatorId },
          assign: { assigneeId: value.assigneeId },
        });
        context.outboxRelay.notify(context.connection);
      }

      return {
        ticketNumber: value.ticketNumber,
        ownerName: value.ownerName,
        changed: value.changed,
      };
    }),
  setTicketUrgency: os.operatorChannel.setTicketUrgency
    .use(operatorConnection)
    .handler(async ({ context, input, errors }) => {
      context.log.set({ urgency: { requested: input.urgency } });

      const changed = await changeTicketUrgency(
        context.db,
        context.connection,
        input.threadId,
        input.operator,
        input.urgency
      );

      if (changed.isErr()) {
        throw changed.error.match({
          TicketNotFound: () => errors.TICKET_NOT_FOUND(),
          TicketNotInQueue: ({ ticketNumber, status }) =>
            errors.TICKET_NOT_IN_QUEUE({ data: { ticketNumber, status } }),
        });
      }

      const { value } = changed;
      context.log.set({
        ticket: { id: value.ticketId },
        urgency: { changed: value.changed },
      });

      if (value.changed) {
        context.log.set({ operator: { id: value.operatorId } });
        context.outboxRelay.notify(context.connection);
      }

      return {
        ticketNumber: value.ticketNumber,
        urgency: value.urgency,
        changed: value.changed,
      };
    }),
  postMessage: os.operatorChannel.postMessage
    .use(operatorConnection)
    .handler(async ({ context, input, errors }) => {
      const posted = await postOperatorMessage(
        context.db,
        context.connection,
        input.threadId,
        input.operator,
        input.message
      );

      if (posted.isErr()) {
        throw posted.error.match({
          TicketNotFound: () => errors.TICKET_NOT_FOUND(),
        });
      }

      const { value } = posted;
      context.log.set({
        ticket: { id: value.ticketId },
        postMessage: { visibility: value.visibility },
      });

      if (value.visibility === "internal_note") {
        context.log.set({ internalNote: { id: value.internalNoteId } });
      } else {
        context.log.set({ message: { id: value.messageId } });
        context.outboxRelay.notify(value.customerTarget);
      }

      return { visibility: value.visibility };
    }),
};
