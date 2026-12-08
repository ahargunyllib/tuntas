import { os } from "../../orpc.ts";
import { customerConnection } from "../channel-connections/middleware.ts";
import { operatorTarget } from "../tickets/service.ts";
import { receiveCustomerMessage } from "./service.ts";

export const customerChannelRouter = {
  receiveMessage: os.customerChannel.receiveMessage
    .use(customerConnection)
    .handler(async ({ context, input }) => {
      const received = await receiveCustomerMessage(
        context.db,
        context.connection,
        input
      );

      if (received.status === "accepted") {
        context.log.set({
          conversation: { id: received.conversationId },
          message: { id: received.messageId },
        });

        if (received.ticket === null) {
          context.wakeAgentRuns?.();
        } else {
          context.log.set({
            ticket: {
              id: received.ticket.ticketId,
              route: received.ticket.route,
            },
          });
          context.outboxRelay.notify(
            operatorTarget(context.connection.businessId)
          );
        }
      }

      context.log.set({ receiveMessage: { status: received.status } });

      return { status: received.status };
    }),
};
