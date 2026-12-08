import { setTimeout } from "node:timers/promises";

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";
import { z } from "zod";

// The customer channel adapter for Telegram (ADR-003). For now it only checks that it can
// reach the server through the contract. Receiving Telegram messages comes with the first slice.

const env = z
  .object({
    SERVER_URL: z.url().default("http://localhost:3000"),
  })
  .parse(process.env);

const server: ServerClient = createORPCClient(
  new RPCLink({ url: new URL("/rpc", env.SERVER_URL).href })
);

const RETRY_DELAY_MS = 1000;
const MAX_ATTEMPTS = 30;

// The server may start after the bot (for example under `vp run dev`), so wait for it.
const ping = async (attempt = 1): Promise<string> => {
  try {
    const { serverTime } = await server.system.ping({ from: "telegram-bot" });
    return serverTime;
  } catch (error) {
    if (attempt >= MAX_ATTEMPTS) {
      throw error;
    }
    await setTimeout(RETRY_DELAY_MS);
    return await ping(attempt + 1);
  }
};

console.log(`telegram-bot reached the server at ${await ping()}`);
