import { os } from "../../orpc.ts";
import { customerConnection } from "../channel-connections/middleware.ts";
import { LINKED_REPLY, NOT_LINKED_REPLY } from "../identity/policy.ts";
import { linkCustomerIdentity } from "../identity/service.ts";
import { customerRatingReply } from "../ratings/policy.ts";
import { rateConversation } from "../ratings/service.ts";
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
  linkIdentity: os.customerChannel.linkIdentity
    .use(customerConnection)
    .handler(async ({ context, input, signal }) => {
      const linked = await linkCustomerIdentity(
        context.db,
        context.tools,
        context.connection,
        { sender: input.sender, token: input.token },
        signal ?? new AbortController().signal
      );

      if (linked.outcome === "linked") {
        context.log.set({
          customer: { id: linked.customerId },
          identityLink: { outcome: "linked", repeated: linked.repeated },
        });

        return { outcome: "linked", reply: LINKED_REPLY };
      }

      context.log.set({
        identityLink: { outcome: "not_linked", reason: linked.reason },
      });

      return { outcome: "not_linked", reply: NOT_LINKED_REPLY };
    }),
  rateConversation: os.customerChannel.rateConversation
    .use(customerConnection)
    .handler(async ({ context, input }) => {
      const outcome = await rateConversation(
        context.db,
        context.connection,
        input
      );

      context.log.set({
        conversation: { id: input.conversationId },
        customerRating: { outcome, score: input.score },
      });

      return { outcome, reply: customerRatingReply(outcome, input.score) };
    }),
};
