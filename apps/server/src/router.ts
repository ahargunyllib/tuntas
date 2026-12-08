import { consoleRouter } from "./modules/console/router.ts";
import { customerChannelRouter } from "./modules/customer-channel/router.ts";
import { operatorChannelRouter } from "./modules/operator-channel/router.ts";
import { outboxRouter } from "./modules/outbox/router.ts";
import { signInRouter } from "./modules/sign-in/router.ts";
import { os } from "./orpc.ts";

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
  signIn: signInRouter,
  console: consoleRouter,
});
