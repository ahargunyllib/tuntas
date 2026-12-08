import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

import { Result } from "better-result";
import { Events } from "discord.js";
import { createRequestLogger, initLogger } from "evlog";
import { z } from "zod";

import {
  createDiscordClient,
  createQueueChannel,
  listenToOperators,
} from "./discord.ts";
import { botEnvironment } from "./environment.ts";
import type { ConfiguredEnvironment } from "./environment.ts";
import { runOutbox } from "./outbox.ts";
import { createServerClient } from "./server-client.ts";

const SERVER_CALL_TIMEOUT_MS = 5000;
const SHUTDOWN_DEADLINE_MS = 8000;
const IDLE_KEEP_ALIVE_MS = 60 * 60 * 1000;
const OUTBOX_RETRY_DELAY = { baseMs: 1000, maxMs: 30_000 };

const env = botEnvironment.parse(process.env);

initLogger({ env: { service: "tuntas-discord-bot" }, redact: true });

const shutdown = new AbortController();
const resources = new AsyncDisposableStack();

const stop = async (signal: NodeJS.Signals) => {
  setTimeout(() => {
    process.exit(1);
  }, SHUTDOWN_DEADLINE_MS).unref();

  const log = createRequestLogger({ operation: "shutdown" });
  log.set({ shutdown: { signal } });

  try {
    shutdown.abort();
    await resources.disposeAsync();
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

const idleUntilStopped = async (): Promise<void> => {
  const slept = await Result.tryPromise(async () => {
    await sleep(IDLE_KEEP_ALIVE_MS, undefined, { signal: shutdown.signal });
  });

  if (slept.isOk()) {
    await idleUntilStopped();
  }
};

const stayIdle = (missing: string[]) => {
  const idle = idleUntilStopped();
  resources.defer(async () => {
    await idle;
  });

  const log = createRequestLogger({ operation: "startup" });
  log.set({ discord: { configured: false, missing } });
  log.warn("Discord isn't configured, so the bot stays idle until it stops");
  log.emit();
};

const connect = async (configured: ConfiguredEnvironment) => {
  const server = createServerClient({
    serverUrl: configured.serverUrl,
    connectionKey: configured.connectionKey,
  });

  const client = createDiscordClient();
  resources.defer(async () => {
    await client.destroy();
  });

  const operators = listenToOperators(client, configured.queueChannelId, {
    server,
    timeoutMs: SERVER_CALL_TIMEOUT_MS,
  });

  resources.defer(async () => {
    await operators.settle();
  });

  const ready = once(client, Events.ClientReady);
  await client.login(configured.token);
  await ready;

  console.log(`discord-bot connected to Discord as ${client.user?.tag}`);

  const outbox = runOutbox({
    server,
    queue: createQueueChannel(client, configured.queueChannelId),
    signal: shutdown.signal,
    retryDelay: OUTBOX_RETRY_DELAY,
  });

  resources.defer(async () => {
    await outbox;
  });
};

if (env.configured) {
  await connect(env);
} else {
  stayIdle(env.missing);
}
