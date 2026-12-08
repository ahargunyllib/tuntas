import { RPCHandler } from "@orpc/server/fetch";
import { evlog } from "evlog/hono";
import type { EvlogVariables } from "evlog/hono";
import { Hono } from "hono";

import { router } from "./router.ts";
import { logRefusalsAsWarnings } from "./wide-event.ts";

const RPC_PREFIX = "/rpc";

export const createApp = () => {
  const rpc = new RPCHandler(router);
  const app = new Hono<EvlogVariables>();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.use(evlog({ enrich: logRefusalsAsWarnings }));

  app.all(`${RPC_PREFIX}/*`, async (c) => {
    const { matched, response } = await rpc.handle(c.req.raw, {
      prefix: RPC_PREFIX,
      context: { log: c.get("log") },
    });

    return matched
      ? c.newResponse(response.body, response)
      : await c.notFound();
  });

  return app;
};
