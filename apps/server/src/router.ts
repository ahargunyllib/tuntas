import { implement } from "@orpc/server";
import { contract } from "@tuntas/contracts";

const os = implement(contract);

export const router = os.router({
  system: {
    ping: os.system.ping.handler(() => ({
      ok: true as const,
      serverTime: new Date().toISOString(),
    })),
  },
});
