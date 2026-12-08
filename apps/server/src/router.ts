import { ORPCError } from "@orpc/server";

import { customerChannelRouter } from "./modules/customer-channel/router.ts";
import { os } from "./orpc.ts";

const notImplemented = () => {
  throw new ORPCError("NOT_IMPLEMENTED");
};

export const router = os.router({
  system: {
    ping: os.system.ping.handler(({ input, context }) => {
      context.log.set({ ping: { from: input.from } });

      return { ok: true as const, serverTime: new Date().toISOString() };
    }),
  },
  customerChannel: customerChannelRouter,
  operatorChannel: {
    claimTicket: os.operatorChannel.claimTicket.handler(notImplemented),
    postMessage: os.operatorChannel.postMessage.handler(notImplemented),
  },
  outbox: {
    stream: os.outbox.stream.handler(notImplemented),
    ack: os.outbox.ack.handler(notImplemented),
  },
});
