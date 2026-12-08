import { implement, ORPCError } from "@orpc/server";
import { contract } from "@tuntas/contracts";
import { evlog } from "evlog/orpc";
import type { EvlogOrpcContext } from "evlog/orpc";

const os = implement(contract).$context<EvlogOrpcContext>().use(evlog());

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
  customerChannel: {
    receiveMessage: os.customerChannel.receiveMessage.handler(notImplemented),
  },
  operatorChannel: {
    claimTicket: os.operatorChannel.claimTicket.handler(notImplemented),
    postMessage: os.operatorChannel.postMessage.handler(notImplemented),
  },
  outbox: {
    stream: os.outbox.stream.handler(notImplemented),
    ack: os.outbox.ack.handler(notImplemented),
  },
});
