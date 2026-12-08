import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const MAIN = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const STAY_ALIVE_MS = 500;

const exitArguments = z.tuple([z.number().nullable()]).rest(z.unknown());

const startBot = (env: NodeJS.ProcessEnv) => {
  const bot = spawn(process.execPath, [MAIN], {
    env: { PATH: process.env.PATH ?? "", NODE_ENV: "production", ...env },
  });

  const output: string[] = [];
  bot.stdout.on("data", (chunk: Buffer) => {
    output.push(chunk.toString());
  });
  bot.stderr.on("data", (chunk: Buffer) => {
    output.push(chunk.toString());
  });

  return { bot, output };
};

const exitCode = async (bot: ReturnType<typeof spawn>) => {
  const [code] = exitArguments.parse(await once(bot, "exit"));

  return code;
};

describe("main", () => {
  it("stays idle without Discord settings and stops cleanly on SIGTERM", async () => {
    const { bot, output } = startBot({
      DISCORD_BOT_TOKEN: "",
      DISCORD_QUEUE_CHANNEL_ID: "",
    });

    const exited = exitCode(bot);

    await sleep(STAY_ALIVE_MS);
    expect(bot.exitCode).toBeNull();

    bot.kill("SIGTERM");

    await expect(exited).resolves.toBe(0);
    expect(output.join("")).toContain("Discord isn't configured");
  });

  it("fails fast on a Discord setting that is present but invalid", async () => {
    const { bot, output } = startBot({
      DISCORD_BOT_TOKEN: "token",
      DISCORD_QUEUE_CHANNEL_ID: "not-a-channel-id",
      DISCORD_CHANNEL_CONNECTION_KEY: "key",
    });

    await expect(exitCode(bot)).resolves.toBe(1);
    expect(output.join("")).toContain("DISCORD_QUEUE_CHANNEL_ID");
  });
});
