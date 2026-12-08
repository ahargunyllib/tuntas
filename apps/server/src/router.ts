import { implement } from "@orpc/server";
import { contract } from "@tuntas/contracts";
import { evlog } from "evlog/orpc";
import type { EvlogOrpcContext } from "evlog/orpc";

const os = implement(contract).$context<EvlogOrpcContext>().use(evlog());

export const router = os.router({
  system: {
    ping: os.system.ping.handler(({ input, context }) => {
      context.log.set({ ping: { from: input.from } });

      return { ok: true as const, serverTime: new Date().toISOString() };
    }),
  },
});
