import { ORPCError } from "@orpc/server";

import { customerChannelRouter } from "./modules/customer-channel/router.ts";
import { operatorChannelRouter } from "./modules/operator-channel/router.ts";
import { outboxRouter } from "./modules/outbox/router.ts";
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
  operatorChannel: operatorChannelRouter,
  outbox: outboxRouter,
  console: {
    knowledge: {
      get: os.console.knowledge.get.handler(notImplemented),
      replace: os.console.knowledge.replace.handler(notImplemented),
    },
    conversations: {
      list: os.console.conversations.list.handler(notImplemented),
      get: os.console.conversations.get.handler(notImplemented),
    },
    tickets: {
      queue: os.console.tickets.queue.handler(notImplemented),
      get: os.console.tickets.get.handler(notImplemented),
    },
  },
});
