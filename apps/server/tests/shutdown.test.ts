import { once } from "node:events";
import { createServer } from "node:http";
import type { Server } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

import { afterEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { shutDown } from "../src/shutdown.ts";

const SLOW_RESPONSE_MS = 300;
const HANGING_RESPONSE_MS = 3000;
const KEEP_ALIVE_TIMEOUT_MS = 5000;

const listeningAddress = z.object({ port: z.number().int().positive() });

const servers: Server[] = [];

const startServer = async ({
  responseMs = SLOW_RESPONSE_MS,
  onResponse = () => {},
} = {}) => {
  const server = createServer((_request, response) => {
    setTimeout(() => {
      response.end("done");
      onResponse();
    }, responseMs);
  });

  server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT_MS;
  servers.push(server);
  server.listen(0);
  await once(server, "listening");
  const { port } = listeningAddress.parse(server.address());

  return { server, url: `http://127.0.0.1:${port}/` };
};

const shutdownOptions = (server: Server) => ({
  controller: new AbortController(),
  server,
  resources: new AsyncDisposableStack(),
  flushTelemetry: async () => {},
  drainMs: 2000,
});

describe(shutDown, () => {
  afterEach(() => {
    for (const server of servers.splice(0)) {
      server.closeAllConnections();
      server.close();
    }
  });

  it("lets a request in flight finish without waiting for idle keep-alive connections", async () => {
    const { server, url } = await startServer();
    const warmUp = await fetch(url);
    await warmUp.text();
    const inFlight = fetch(url);
    await sleep(50);

    const startedAt = performance.now();
    const outcome = await shutDown(shutdownOptions(server));
    const response = await inFlight;

    expect(outcome).toBe("clean");
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("done");
    expect(performance.now() - startedAt).toBeLessThan(
      KEEP_ALIVE_TIMEOUT_MS / 2
    );
  });

  it("refuses new connections once shutdown starts", async () => {
    const { server, url } = await startServer();
    const inFlight = fetch(url);
    await sleep(50);

    const shutdown = shutDown(shutdownOptions(server));

    await expect(fetch(url)).rejects.toThrow("fetch failed");
    const response = await inFlight;

    expect(response.status).toBe(200);
    await expect(shutdown).resolves.toBe("clean");
  });

  it("cuts a request that outlives the drain budget and reports the deadline", async () => {
    const { server, url } = await startServer({
      responseMs: HANGING_RESPONSE_MS,
    });

    const inFlight = fetch(url);
    await sleep(50);

    const startedAt = performance.now();

    const outcome = await shutDown({
      ...shutdownOptions(server),
      drainMs: 200,
    });

    expect(outcome).toBe("deadline");
    await expect(inFlight).rejects.toThrow("fetch failed");
    expect(performance.now() - startedAt).toBeLessThan(HANGING_RESPONSE_MS);
  });

  it("still flushes telemetry after cutting a request", async () => {
    const { server, url } = await startServer({
      responseMs: HANGING_RESPONSE_MS,
    });

    const inFlight = fetch(url);
    await sleep(50);
    let telemetryFlushed = false;

    await shutDown({
      ...shutdownOptions(server),
      drainMs: 200,
      flushTelemetry: async () => {
        telemetryFlushed = true;
        await Promise.resolve();
      },
    });

    await expect(inFlight).rejects.toThrow("fetch failed");
    expect(telemetryFlushed).toBeTruthy();
  });

  it("aborts background work first and flushes telemetry last", async () => {
    const steps: string[] = [];

    const { server, url } = await startServer({
      onResponse: () => {
        steps.push("request finished");
      },
    });

    const options = shutdownOptions(server);
    options.controller.signal.addEventListener("abort", () => {
      steps.push("background work aborted");
    });
    options.resources.defer(() => {
      steps.push("resources released");
    });
    const inFlight = fetch(url);
    await sleep(50);

    await shutDown({
      ...options,
      flushTelemetry: async () => {
        steps.push("telemetry flushed");
        await Promise.resolve();
      },
    });
    await inFlight;

    expect(steps).toStrictEqual([
      "background work aborted",
      "request finished",
      "resources released",
      "telemetry flushed",
    ]);
  });
});
