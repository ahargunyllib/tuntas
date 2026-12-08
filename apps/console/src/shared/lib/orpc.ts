import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { ServerClient } from "@tuntas/contracts";
import { z } from "zod";

const env = z
  .object({
    DEV: z.boolean(),
    VITE_MOCK_SERVER: z.stringbool().default(false),
  })
  .parse(import.meta.env);

export const usesMockServer = env.DEV && env.VITE_MOCK_SERVER;

const url = new URL("/rpc", window.location.origin).href;

const fetchFromMockServer = async (request: Request) => {
  const { handleMockRequest } = await import("./mock-server/handle-request.ts");

  return await handleMockRequest(request);
};

const link = new RPCLink(
  usesMockServer ? { url, fetch: fetchFromMockServer } : { url }
);

export const client: ServerClient = createORPCClient(link);

export const orpc = createTanstackQueryUtils(client);
