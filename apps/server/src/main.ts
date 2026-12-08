import { createServer } from "node:http";

import { getRequestListener } from "@hono/node-server";
import { createDB, LOCAL_DATABASE_URL } from "@tuntas/db";
import { createRequestLogger, initLogger } from "evlog";
import { Pool } from "pg";
import { z } from "zod";

import { createApp } from "./app.ts";
import { migrateDatabase } from "./migrate.ts";
import { createOutboxRelay } from "./modules/outbox/relay.ts";
import { seedDatabase } from "./seed.ts";
import { shutDown } from "./shutdown.ts";
import { flushTelemetry } from "./telemetry.ts";

const SHUTDOWN_DRAIN_MS = 6000;
const SHUTDOWN_DEADLINE_MS = 8000;

const startServer = () => {
  const env = z
    .object({
      PORT: z.coerce.number().int().positive().default(3000),
      DATABASE_URL: z.url().default(LOCAL_DATABASE_URL),
    })
    .parse(process.env);

  initLogger({ env: { service: "tuntas-server" }, redact: true });

  const backgroundWork = new AbortController();
  const resources = new AsyncDisposableStack();
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  resources.defer(async () => {
    await pool.end();
  });

  const handleRequest = getRequestListener(
    createApp({
      db: createDB(pool),
      outboxRelay: createOutboxRelay(backgroundWork.signal),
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

const seed = async () => {
  const env = z
    .object({ DATABASE_URL: z.url().default(LOCAL_DATABASE_URL) })
    .parse(process.env);

  const { businessId, keys } = await seedDatabase(env.DATABASE_URL);
  console.log(`Seeded business ${businessId}. Connection keys, shown once:`);
  console.log(`  telegram: ${keys.telegram}`);
  console.log(`  discord:  ${keys.discord}`);
};

switch (process.argv[2]) {
  case "migrate": {
    await migrate();
    break;
  }

  case "seed": {
    await seed();
    break;
  }

  default: {
    startServer();
  }
}
