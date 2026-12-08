import { z } from "zod";

const snowflake = z.string().regex(/^\d{17,20}$/u);

export const botEnvironment = z.object({
  DISCORD_BOT_TOKEN: z.string().min(1),
  DISCORD_QUEUE_CHANNEL_ID: snowflake,
  CHANNEL_CONNECTION_KEY: z.string().min(1),
  SERVER_URL: z.url().default("http://localhost:3000"),
});
