import { serve } from "@hono/node-server";
import {
  createMockApiApp,
  LOCAL_MOCK_API_PORT,
} from "@tuntas/simulation/mock-api";
import { SIMULATED_MOCK_APIS } from "@tuntas/simulation/mock-apis";
import { z } from "zod";

const env = z
  .object({
    SIMULATION_API_HOSTNAME: z.string().trim().min(1).default("127.0.0.1"),
    SIMULATION_API_PORT: z.coerce
      .number()
      .int()
      .positive()
      .default(LOCAL_MOCK_API_PORT),
    TELEGRAM_BOT_USERNAME: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value === "" ? undefined : value)),
  })
  .parse(process.env);

serve(
  {
    fetch: createMockApiApp(SIMULATED_MOCK_APIS, {
      telegramBotUsername: env.TELEGRAM_BOT_USERNAME,
    }).fetch,
    hostname: env.SIMULATION_API_HOSTNAME,
    port: env.SIMULATION_API_PORT,
  },
  () => {
    console.log(
      `Mock APIs of the Simulated Businesses listening on http://${env.SIMULATION_API_HOSTNAME}:${env.SIMULATION_API_PORT}`
    );
  }
);
