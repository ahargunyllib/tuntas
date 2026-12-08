import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";
import { describe, expect, it } from "vite-plus/test";

import { createApp } from "../src/app.ts";

const app = createApp();

/** A client typed by the contract alone, calling the app in memory. */
const client: ServerClient = createORPCClient(
  new RPCLink({
    url: "http://localhost/rpc",
    fetch: async (request) => await app.fetch(request),
  })
);

describe(createApp, () => {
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
});
