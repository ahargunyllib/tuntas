import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, it } from "vite-plus/test";

import { idleUntil, readEnv } from "../src/env.ts";

describe(readEnv, () => {
  it("stays unconfigured when the token and the connection key are missing or blank", () => {
    expect(
      readEnv({ TELEGRAM_BOT_TOKEN: "", SERVER_URL: "http://server:3000" })
    ).toStrictEqual({
      configured: false,
      missing: ["TELEGRAM_BOT_TOKEN", "CHANNEL_CONNECTION_KEY"],
    });
    expect(
      readEnv({ TELEGRAM_BOT_TOKEN: "123:abc", CHANNEL_CONNECTION_KEY: "  " })
    ).toStrictEqual({ configured: false, missing: ["CHANNEL_CONNECTION_KEY"] });
  });

  it("is configured when both are present", () => {
    expect(
      readEnv({
        TELEGRAM_BOT_TOKEN: "123:abc-DEF_1",
        CHANNEL_CONNECTION_KEY: "key",
      })
    ).toStrictEqual({
      configured: true,
      telegramBotToken: "123:abc-DEF_1",
      channelConnectionKey: "key",
      serverUrl: "http://localhost:3000",
    });
  });

  it("fails fast on a token that isn't one", () => {
    expect(() =>
      readEnv({
        TELEGRAM_BOT_TOKEN: "not-a-token",
        CHANNEL_CONNECTION_KEY: "key",
      })
    ).toThrow("Expected a token from BotFather");
  });
});

describe(idleUntil, () => {
  it("waits until shutdown, then returns", async () => {
    const shutdown = new AbortController();
    let returned = false;

    const idle = (async () => {
      await idleUntil(shutdown.signal);
      returned = true;
    })();

    await sleep(20);
    expect(returned).toBeFalsy();

    shutdown.abort();
    await idle;

    expect(returned).toBeTruthy();
  });
});
