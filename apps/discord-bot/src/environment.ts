import { z } from "zod";

const unset = z
  .string()
  .optional()
  .transform((value) => (value?.trim() === "" ? undefined : value));

const secret = unset.pipe(z.string().min(1).optional());

const snowflake = unset.pipe(
  z
    .string()
    .regex(/^\d{17,20}$/u)
    .optional()
);

export const botEnvironment = z
  .object({
    DISCORD_BOT_TOKEN: secret,
    DISCORD_QUEUE_CHANNEL_ID: snowflake,
    DISCORD_CHANNEL_CONNECTION_KEY: secret,
    SERVER_URL: unset.pipe(z.url().default("http://localhost:3000")),
  })
  .transform((env) => {
    const {
      DISCORD_BOT_TOKEN: token,
      DISCORD_QUEUE_CHANNEL_ID: queueChannelId,
      DISCORD_CHANNEL_CONNECTION_KEY: connectionKey,
      SERVER_URL: serverUrl,
    } = env;

    if (
      token === undefined ||
      queueChannelId === undefined ||
      connectionKey === undefined
    ) {
      const missing = Object.entries({
        DISCORD_BOT_TOKEN: token,
        DISCORD_QUEUE_CHANNEL_ID: queueChannelId,
        DISCORD_CHANNEL_CONNECTION_KEY: connectionKey,
      }).flatMap(([name, value]) => (value === undefined ? [name] : []));

      return { configured: false as const, missing };
    }

    return {
      configured: true as const,
      token,
      queueChannelId,
      connectionKey,
      serverUrl,
    };
  });

export type ConfiguredEnvironment = Extract<
  z.infer<typeof botEnvironment>,
  { configured: true }
>;
