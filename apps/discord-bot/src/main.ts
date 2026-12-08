import { once } from "node:events";

import { Events } from "discord.js";
import { createRequestLogger, initLogger } from "evlog";
import { z } from "zod";

import {
  createDiscordClient,
  createQueueChannel,
  listenToOperators,
} from "./discord.ts";
import { botEnvironment } from "./environment.ts";
import { runOutbox } from "./outbox.ts";
import { createServerClient } from "./server-client.ts";

const SERVER_CALL_TIMEOUT_MS = 5000;
const SHUTDOWN_DEADLINE_MS = 8000;
const OUTBOX_RETRY_DELAY = { baseMs: 1000, maxMs: 30_000 };

const env = botEnvironment.parse(process.env);

initLogger({ env: { service: "tuntas-discord-bot" }, redact: true });

const shutdown = new AbortController();

const server = createServerClient({
  serverUrl: env.SERVER_URL,
  connectionKey: env.CHANNEL_CONNECTION_KEY,
});

const client = createDiscordClient();

const operators = listenToOperators(client, env.DISCORD_QUEUE_CHANNEL_ID, {
  server,
  timeoutMs: SERVER_CALL_TIMEOUT_MS,
});

const ready = once(client, Events.ClientReady);

await client.login(env.DISCORD_BOT_TOKEN);

await ready;

console.log(`discord-bot connected to Discord as ${client.user?.tag}`);

const outbox = runOutbox({
  server,
  queue: createQueueChannel(client, env.DISCORD_QUEUE_CHANNEL_ID),
  signal: shutdown.signal,
  retryDelay: OUTBOX_RETRY_DELAY,
});

const stop = async (signal: NodeJS.Signals) => {
  setTimeout(() => {
    process.exit(1);
  }, SHUTDOWN_DEADLINE_MS).unref();

  const log = createRequestLogger({ operation: "shutdown" });
  log.set({ shutdown: { signal } });

  try {
    shutdown.abort();
    await outbox;
    await operators.settle();
    await client.destroy();
    log.set({ shutdown: { outcome: "clean" } });
    log.emit();
    process.exit(0);
  } catch (error) {
    log.error(z.instanceof(Error).parse(error));
    log.emit();
    process.exit(1);
  }
};

const onSignal = (signal: NodeJS.Signals) => {
  if (shutdown.signal.aborted) {
    return;
  }

  void stop(signal);
};

process.on("SIGTERM", onSignal);

process.on("SIGINT", onSignal);
