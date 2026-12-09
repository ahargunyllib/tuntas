import { createServer } from "node:http";

import { getRequestListener } from "@hono/node-server";
import { createDB, LOCAL_DATABASE_URL } from "@tuntas/db";
import type { DB } from "@tuntas/db";
import { createRequestLogger, initLogger } from "evlog";
import { Pool } from "pg";
import { z } from "zod";

import { createApp } from "./app.ts";
import { issueConsoleBusinessKeys } from "./connection-keys.ts";
import { migrateDatabase } from "./migrate.ts";
import { createOpenRouterModel } from "./modules/agent-runs/model.ts";
import { startAgentRunWorker } from "./modules/agent-runs/service.ts";
import { findSeededBusiness } from "./modules/console/business.ts";
import { startIdleCloseWorker } from "./modules/conversations/service.ts";
import type { OutboxRelay } from "./modules/outbox/relay.ts";
import { createOutboxRelay } from "./modules/outbox/relay.ts";
import { consoleSignInFrom } from "./modules/sign-in/auth.ts";
import { signInEnvVariables } from "./modules/sign-in/settings.ts";
import { startNoReplyWorker } from "./modules/tickets/service.ts";
import { shutDown } from "./shutdown.ts";
import { flushTelemetry } from "./telemetry.ts";

const SHUTDOWN_DRAIN_MS = 6000;
const SHUTDOWN_DEADLINE_MS = 8000;
const DEFAULT_AI_MODEL = "deepseek/deepseek-v4.1-flash-1017";

const AGENT_RUN_QUIET_MS = 3000;
const AGENT_RUN_TIMEOUT_MS = 60_000;
const AGENT_RUN_RETRY_DELAYS_MS = [10_000, 30_000];
const AGENT_RUN_LANES = 4;
const AGENT_RUN_SWEEP_MS = 5000;
const AGENT_RUN_WAKE_MARGIN_MS = 250;
const IDLE_CLOSE_SWEEP_MS = 60_000;
const NO_REPLY_SWEEP_MS = 60_000;

interface AgentRunSetup {
  apiKey: string | undefined;
  modelId: string;
  db: DB;
  outboxRelay: OutboxRelay;
  resources: AsyncDisposableStack;
  shutdown: AbortSignal;
}

const startAgentRuns = async (setup: AgentRunSetup) => {
  if (setup.apiKey === undefined) {
    const log = createRequestLogger({ operation: "agent_runs" });

    log.warn("Agent runs are disabled: OPENROUTER_API_KEY is not set");
    log.emit();

    return null;
  }

  const worker = await startAgentRunWorker(
    {
      db: setup.db,
      model: createOpenRouterModel(setup.apiKey, setup.modelId),
      outboxRelay: setup.outboxRelay,
      settings: {
        quietMs: AGENT_RUN_QUIET_MS,
        runTimeoutMs: AGENT_RUN_TIMEOUT_MS,
        retryDelaysMs: AGENT_RUN_RETRY_DELAYS_MS,
      },
    },
    {
      lanes: AGENT_RUN_LANES,
      sweepMs: AGENT_RUN_SWEEP_MS,
      wakeDelayMs: AGENT_RUN_QUIET_MS + AGENT_RUN_WAKE_MARGIN_MS,
    },
    setup.shutdown
  );

  setup.resources.use(worker);

  return worker.wake;
};

const startServer = async () => {
  const env = z
    .object({
      PORT: z.coerce.number().int().positive().default(3000),
      DATABASE_URL: z.url().default(LOCAL_DATABASE_URL),
      OPENROUTER_API_KEY: z
        .string()
        .trim()
        .default("")
        .transform((key) => (key === "" ? undefined : key)),
      AI_MODEL: z.string().min(1).default(DEFAULT_AI_MODEL),
      ...signInEnvVariables,
    })
    .parse(process.env);

  initLogger({ env: { service: "tuntas-server" }, redact: true });

  const backgroundWork = new AbortController();
  const resources = new AsyncDisposableStack();
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  resources.defer(async () => {
    await pool.end();
  });

  const db = createDB(pool);
  const outboxRelay = createOutboxRelay(backgroundWork.signal);

  resources.use(
    startIdleCloseWorker(
      db,
      { sweepMs: IDLE_CLOSE_SWEEP_MS },
      backgroundWork.signal
    )
  );

  resources.use(
    startNoReplyWorker(
      db,
      outboxRelay,
      { sweepMs: NO_REPLY_SWEEP_MS },
      backgroundWork.signal
    )
  );

  const wakeAgentRuns = await startAgentRuns({
    apiKey: env.OPENROUTER_API_KEY,
    modelId: env.AI_MODEL,
    db,
    outboxRelay,
    resources,
    shutdown: backgroundWork.signal,
  });

  const consoleSignIn = consoleSignInFrom(db, env);

  if (consoleSignIn.status === "unavailable") {
    const log = createRequestLogger({ operation: "sign_in" });

    log.set({ signIn: { missingSettings: consoleSignIn.missingSettings } });
    log.warn("Console sign-in is disabled: settings are missing or invalid");
    log.emit();
  }

  const handleRequest = getRequestListener(
    createApp({
      db,
      outboxRelay,
      wakeAgentRuns,
      findConsoleBusiness: findSeededBusiness,
      consoleSignIn,
    }).fetch
  );

  const server = createServer((request, response) => {
    void handleRequest(request, response);
  });

  server.listen(env.PORT, () => {
    console.log(`server listening on http://localhost:${env.PORT}`);
  });

  const stop = async (signal: NodeJS.Signals) => {
    setTimeout(() => {
      process.exit(1);
    }, SHUTDOWN_DEADLINE_MS).unref();

    const log = createRequestLogger({ operation: "shutdown" });
    log.set({ shutdown: { signal } });

    try {
      const outcome = await shutDown({
        controller: backgroundWork,
        server,
        resources,
        flushTelemetry,
        drainMs: SHUTDOWN_DRAIN_MS,
      });

      log.set({ shutdown: { outcome } });

      if (outcome === "deadline") {
        log.warn("requests outlived the drain budget and were cut");
      }

      log.emit();
      process.exit(outcome === "clean" ? 0 : 1);
    } catch (error) {
      log.error(z.instanceof(Error).parse(error));
      log.emit();
      process.exit(1);
    }
  };

  const onSignal = (signal: NodeJS.Signals) => {
    if (backgroundWork.signal.aborted) {
      return;
    }

    void stop(signal);
  };

  process.on("SIGTERM", onSignal);
  process.on("SIGINT", onSignal);
};

const migrate = async () => {
  const env = z.object({ DATABASE_URL: z.url() }).parse(process.env);
  await migrateDatabase(env.DATABASE_URL);
  console.log("Migrations applied.");
};

const connectionKeys = async () => {
  const env = z
    .object({ DATABASE_URL: z.url().default(LOCAL_DATABASE_URL) })
    .parse(process.env);

  const businessName = z
    .string()
    .trim()
    .min(1)
    .optional()
    .parse(process.argv[3]);

  const issued = await issueConsoleBusinessKeys(env.DATABASE_URL, businessName);

  if (issued.isErr()) {
    console.error(
      `${issued.error.message}. Run it again with the name: connection-keys "<business name>"`
    );
    process.exitCode = 1;

    return;
  }

  const { business, created, keys } = issued.value;
  console.log(
    `${created ? "Created" : "Using"} Business "${business.name}" (${business.id}).`
  );
  console.log("New connection keys, shown once. The old keys stop working:");
  console.log(`  telegram: ${keys.telegram}`);
  console.log(`  discord:  ${keys.discord}`);
};

switch (process.argv[2]) {
  case "migrate": {
    await migrate();
    break;
  }

  case "connection-keys": {
    await connectionKeys();
    break;
  }

  default: {
    await startServer();
  }
}
