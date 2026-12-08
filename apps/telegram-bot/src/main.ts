import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";
import { createRequestLogger, initLogger } from "evlog";
import { BotError } from "grammy";
import { z } from "zod";

import { createBot, POLLING_TIMEOUT_SECONDS } from "./bot.ts";
import {
  ConnectionKeyRefused,
  connectionKeyRefused,
} from "./connection-refused.ts";
import { idleUntil, readEnv } from "./env.ts";
import { deliverOutbox } from "./outbox.ts";

const SHUTDOWN_DEADLINE_MS = 8000;
const RECONNECT_INITIAL_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 30_000;

const env = readEnv(process.env);

initLogger({ env: { service: "tuntas-telegram-bot" }, redact: true });

const shutdown = new AbortController();

const refusedPolling = z
  .instanceof(BotError)
  .refine((stopped) => ConnectionKeyRefused.is(stopped.error));

const onSignal = (signal: NodeJS.Signals) => {
  if (shutdown.signal.aborted) {
    return;
  }

  setTimeout(() => {
    process.exit(1);
  }, SHUTDOWN_DEADLINE_MS).unref();

  const log = createRequestLogger({ operation: "shutdown" });
  log.set({ shutdown: { signal } });
  log.emit();
  shutdown.abort();
};

process.on("SIGTERM", onSignal);

process.on("SIGINT", onSignal);

const run = async (
  telegramBotToken: string,
  channelConnectionKey: string,
  serverUrl: string
) => {
  const server: ServerClient = createORPCClient(
    new RPCLink({
      url: new URL("/rpc", serverUrl).href,
      headers: { authorization: `Bearer ${channelConnectionKey}` },
    })
  );

  const bot = createBot(telegramBotToken, server);

  const stopPolling = async () => {
    try {
      await bot.stop();
    } catch (error) {
      const log = createRequestLogger({ operation: "stop_polling" });
      log.error(z.instanceof(Error).parse(error));
      log.emit();
    }
  };

  shutdown.signal.addEventListener(
    "abort",
    () => {
      void stopPolling();
    },
    { once: true }
  );

  let refused = false;

  const stopOnRefusal = () => {
    if (refused) {
      return;
    }

    refused = true;
    const log = createRequestLogger({ operation: "connection_key" });
    log.error(connectionKeyRefused());
    log.warn("the bot stays idle until it restarts with a valid key");
    log.emit();
  };

  const polling = async () => {
    try {
      await bot.start({
        allowed_updates: ["message"],
        timeout: POLLING_TIMEOUT_SECONDS,
        onStart: (me) => {
          console.log(`telegram-bot polling as @${me.username}`);
        },
      });
    } catch (error) {
      if (!refusedPolling.safeParse(error).success) {
        throw error;
      }

      stopOnRefusal();
    }
  };

  const delivering = async () => {
    const end = await deliverOutbox({
      server,
      api: bot.api,
      shutdown: shutdown.signal,
      reconnectDelay: {
        initialMs: RECONNECT_INITIAL_DELAY_MS,
        maxMs: RECONNECT_MAX_DELAY_MS,
      },
    });

    if (end === "connection_refused") {
      stopOnRefusal();
    }
  };

  await Promise.all([polling(), delivering()]);

  if (refused) {
    await idleUntil(shutdown.signal);
  }
};

if (env.configured) {
  try {
    await run(env.telegramBotToken, env.channelConnectionKey, env.serverUrl);
  } catch (error) {
    const log = createRequestLogger({ operation: "polling" });
    log.error(z.instanceof(Error).parse(error));
    log.emit();
    process.exit(1);
  }
} else {
  const log = createRequestLogger({ operation: "startup" });
  log.set({ startup: { configured: false, missing: env.missing } });
  log.warn("not configured, so the bot stays idle until it is stopped");
  log.emit();
  await idleUntil(shutdown.signal);
}

process.exit(0);
