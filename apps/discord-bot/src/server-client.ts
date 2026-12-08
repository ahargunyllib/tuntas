import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";

export interface ServerConnection {
  serverUrl: string;
  connectionKey: string;
  fetch?: typeof globalThis.fetch;
}

export const createServerClient = ({
  serverUrl,
  connectionKey,
  fetch = globalThis.fetch,
}: ServerConnection): ServerClient =>
  createORPCClient(
    new RPCLink({
      url: new URL("/rpc", serverUrl).href,
      headers: { authorization: `Bearer ${connectionKey}` },
      fetch: async (request, init) => await fetch(request, init),
    })
  );
