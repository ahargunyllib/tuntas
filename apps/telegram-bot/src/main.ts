import { setTimeout } from "node:timers/promises";

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";
import { z } from "zod";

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

const waitForServer = async (attempt = 1): Promise<string> => {
  try {
    const { serverTime } = await server.system.ping({ from: "telegram-bot" });

    return serverTime;
  } catch (error) {
    if (attempt >= MAX_ATTEMPTS) {
      throw error;
    }

    await setTimeout(RETRY_DELAY_MS);

    return await waitForServer(attempt + 1);
  }
};

console.log(`telegram-bot reached the server at ${await waitForServer()}`);
