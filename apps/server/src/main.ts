import { serve } from "@hono/node-server";
import { initLogger } from "evlog";
import { z } from "zod";

import { createApp } from "./app.ts";

const env = z
  .object({
    PORT: z.coerce.number().int().positive().default(3000),
  })
  .parse(process.env);

initLogger({ env: { service: "tuntas-server" }, redact: true });

const server = serve({ fetch: createApp().fetch, port: env.PORT }, (info) => {
  console.log(`server listening on http://localhost:${info.port}`);
});

const shutdown = () => {
  server.close();
};

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
