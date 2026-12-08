import { context, trace } from "@opentelemetry/api";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";
import { initLogger } from "evlog";
import type { WideEvent } from "evlog";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { createApp } from "../src/app.ts";

const events: WideEvent[] = [];

initLogger({
  silent: true,
  drain: ({ event }) => {
    events.push(event);
  },
});

new NodeTracerProvider().register();

const app = createApp();

const client: ServerClient = createORPCClient(
  new RPCLink({
    url: "http://localhost/rpc",
    fetch: async (request) => await app.fetch(request),
  })
);

describe(createApp, () => {
  beforeEach(() => {
    events.length = 0;
  });

  it("answers the health check", async () => {
    const response = await app.request("/health");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({ status: "ok" });
  });

  it("serves the contract", async () => {
    const result = await client.system.ping({ from: "test" });

    expect(result).toMatchObject({ ok: true });
    expect(Date.parse(result.serverTime)).not.toBeNaN();
  });

  it("rejects input that breaks the contract", async () => {
    await expect(client.system.ping({ from: "" })).rejects.toThrow(
      "Input validation failed"
    );
  });

  it("logs one wide event per procedure call", async () => {
    await client.system.ping({ from: "test" });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      method: "POST",
      path: "/rpc/system/ping",
      status: 200,
      level: "info",
      operation: "system.ping",
      ping: { from: "test" },
    });
  });

  it("logs a rejected call as a warning without the rejected input", async () => {
    await expect(client.system.ping({ from: "" })).rejects.toThrow(
      "Input validation failed"
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      status: 400,
      level: "warn",
      operation: "system.ping",
      error: { message: "Input validation failed", cause: undefined },
    });
  });

  it("links the wide event to the active trace", async () => {
    const span = trace.getTracer("test").startSpan("request");
    const spanContext = trace.setSpan(context.active(), span);

    await context.with(spanContext, async () => {
      await client.system.ping({ from: "test" });
    });
    span.end();

    expect(events[0]).toMatchObject({
      traceId: span.spanContext().traceId,
      spanId: span.spanContext().spanId,
    });
  });

  it("logs nothing for the health check", async () => {
    await app.request("/health");

    expect(events).toHaveLength(0);
  });
});
