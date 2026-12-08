import { createServer } from "node:http";

import { getRequestListener } from "@hono/node-server";
import { createRequestLogger, initLogger } from "evlog";
import { z } from "zod";

import { createApp } from "./app.ts";
import { migrateDatabase } from "./migrate.ts";
import { shutDown } from "./shutdown.ts";
import { flushTelemetry } from "./telemetry.ts";

const SHUTDOWN_DRAIN_MS = 6000;
const SHUTDOWN_DEADLINE_MS = 8000;

const startServer = () => {
  const env = z
    .object({
      PORT: z.coerce.number().int().positive().default(3000),
    })
    .parse(process.env);

  initLogger({ env: { service: "tuntas-server" }, redact: true });

  const backgroundWork = new AbortController();
  const resources = new AsyncDisposableStack();
  const handleRequest = getRequestListener(createApp().fetch);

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

if (process.argv[2] === "migrate") {
  await migrate();
} else {
  startServer();
}
