import { setTimeout as sleep } from "node:timers/promises";

import { Result } from "better-result";
import { z } from "zod";

const LONGEST_TIMER_MS = 2_147_483_647;

const blankAsMissing = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === "" ? undefined : value));

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: blankAsMissing.pipe(
    z
      .string()
      .regex(/^\d+:[\w-]+$/u, "Expected a token from BotFather")
      .optional()
  ),
  CHANNEL_CONNECTION_KEY: blankAsMissing,
  SERVER_URL: z.url().default("http://localhost:3000"),
});

export type BotEnv =
  | {
      configured: true;
      telegramBotToken: string;
      channelConnectionKey: string;
      serverUrl: string;
    }
  | { configured: false; missing: string[] };

export const readEnv = (source: NodeJS.ProcessEnv): BotEnv => {
  const env = envSchema.parse(source);

  if (
    env.TELEGRAM_BOT_TOKEN === undefined ||
    env.CHANNEL_CONNECTION_KEY === undefined
  ) {
    const missing: string[] = [];

    if (env.TELEGRAM_BOT_TOKEN === undefined) {
      missing.push("TELEGRAM_BOT_TOKEN");
    }

    if (env.CHANNEL_CONNECTION_KEY === undefined) {
      missing.push("CHANNEL_CONNECTION_KEY");
    }

    return { configured: false, missing };
  }

  return {
    configured: true,
    telegramBotToken: env.TELEGRAM_BOT_TOKEN,
    channelConnectionKey: env.CHANNEL_CONNECTION_KEY,
    serverUrl: env.SERVER_URL,
  };
};

export const idleUntil = async (shutdown: AbortSignal): Promise<void> => {
  if (shutdown.aborted) {
    return;
  }

  await Result.tryPromise(async () => {
    await sleep(LONGEST_TIMER_MS, undefined, { signal: shutdown });
  });

  await idleUntil(shutdown);
};
