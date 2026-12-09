import { serve } from "@hono/node-server";
import { z } from "zod";

import { createMockApiApp, LOCAL_MOCK_API_PORT } from "../mock-api/app.ts";
import { SIMULATED_BUSINESSES } from "../simulated-businesses.ts";

const { SIMULATION_API_PORT: port } = z
  .object({
    SIMULATION_API_PORT: z.coerce
      .number()
      .int()
      .positive()
      .default(LOCAL_MOCK_API_PORT),
  })
  .parse(process.env);

serve(
  {
    fetch: createMockApiApp(SIMULATED_BUSINESSES.map(({ mockApi }) => mockApi))
      .fetch,
    hostname: "127.0.0.1",
    port,
  },
  () => {
    console.log(
      `Mock APIs of the Simulated Businesses listening on http://127.0.0.1:${port}`
    );
  }
);
