import { os } from "../../orpc.ts";
import { customerConnection } from "../channel-connections/middleware.ts";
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
        context.wakeAgentRuns?.();
        context.log.set({
          conversation: { id: received.conversationId },
          message: { id: received.messageId },
        });
      }

      context.log.set({ receiveMessage: { status: received.status } });

      return { status: received.status };
    }),
};
