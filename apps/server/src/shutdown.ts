import type { Server } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

export type ShutdownOutcome = "clean" | "deadline";

interface ShutdownOptions {
  controller: AbortController;
  server: Server;
  resources: AsyncDisposableStack;
  flushTelemetry: () => Promise<void>;
  drainMs: number;
}

const IDLE_CONNECTION_SWEEP_MS = 50;

const drain = async (
  server: Server,
  drainMs: number
): Promise<ShutdownOutcome> => {
  const { promise: closed, resolve } = Promise.withResolvers<"clean">();
  server.close(() => {
    resolve("clean");
  });

  using sweep = new DisposableStack();

  const sweepTimer = setInterval(() => {
    server.closeIdleConnections();
  }, IDLE_CONNECTION_SWEEP_MS);

  sweep.defer(() => {
    clearInterval(sweepTimer);
  });

  const outcome = await Promise.race([
    closed,
    sleep(drainMs, "deadline" as const, { ref: false }),
  ]);

  if (outcome === "deadline") {
    server.closeAllConnections();
    await closed;
  }

  return outcome;
};

export const shutDown = async ({
  controller,
  server,
  resources,
  flushTelemetry,
  drainMs,
}: ShutdownOptions): Promise<ShutdownOutcome> => {
  controller.abort();
  const outcome = await drain(server, drainMs);
  await resources.disposeAsync();
  await flushTelemetry();

  return outcome;
};
