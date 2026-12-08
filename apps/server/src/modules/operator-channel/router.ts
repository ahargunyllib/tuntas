import { os } from "../../orpc.ts";
import { operatorConnection } from "../channel-connections/middleware.ts";
import { claimTicket, postOperatorMessage } from "./service.ts";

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
