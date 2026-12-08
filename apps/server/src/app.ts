import { RPCHandler } from "@orpc/server/fetch";
import { Hono } from "hono";

import { router } from "./router.ts";

const RPC_PREFIX = "/rpc";

export const createApp = () => {
  const rpc = new RPCHandler(router);
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.all(`${RPC_PREFIX}/*`, async (c) => {
    const { matched, response } = await rpc.handle(c.req.raw, {
      prefix: RPC_PREFIX,
      context: {},
    });
    return matched
      ? c.newResponse(response.body, response)
      : await c.notFound();
  });

  return app;
};
