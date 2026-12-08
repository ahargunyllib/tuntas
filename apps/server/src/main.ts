import { serve } from "@hono/node-server";
import { z } from "zod";

import { createApp } from "./app.ts";

const env = z
  .object({
    PORT: z.coerce.number().int().positive().default(3000),
  })
  .parse(process.env);

const server = serve({ fetch: createApp().fetch, port: env.PORT }, (info) => {
  console.log(`server listening on http://localhost:${info.port}`);
});

// Stop accepting connections; the process exits once open requests finish.
const shutdown = () => {
  server.close();
};

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
