import { spawn } from "node:child_process";
import { on, once } from "node:events";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const MAIN = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const IDLE_NOTICE = "Discord isn't configured";

const exitArguments = z.tuple([z.number().nullable()]).rest(z.unknown());

const startBot = (env: NodeJS.ProcessEnv) => {
  const bot = spawn(process.execPath, [MAIN], {
    env: { PATH: process.env.PATH ?? "", NODE_ENV: "production", ...env },
  });

  const output = new PassThrough();
  bot.stdout.pipe(output, { end: false });
  bot.stderr.pipe(output, { end: false });

  return { bot, output };
};

const waitForOutput = async (output: PassThrough, text: string) => {
  let seen = "";

  for await (const [chunk] of on(output, "data")) {
    seen += String(chunk);

    if (seen.includes(text)) {
      return seen;
    }
  }

  return seen;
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

    await waitForOutput(output, IDLE_NOTICE);
    expect(bot.exitCode).toBeNull();

    const stopped = waitForOutput(output, '"outcome":"clean"');
    bot.kill("SIGTERM");

    await expect(exited).resolves.toBe(0);
    await expect(stopped).resolves.toContain('"outcome":"clean"');
  });

  it("fails fast on a Discord setting that is present but invalid", async () => {
    const { bot, output } = startBot({
      DISCORD_BOT_TOKEN: "token",
      DISCORD_QUEUE_CHANNEL_ID: "not-a-channel-id",
      CHANNEL_CONNECTION_KEY: "key",
    });

    const failure = waitForOutput(output, "DISCORD_QUEUE_CHANNEL_ID");

    await expect(exitCode(bot)).resolves.toBe(1);
    await expect(failure).resolves.toContain("DISCORD_QUEUE_CHANNEL_ID");
  });
});
