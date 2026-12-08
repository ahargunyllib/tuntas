import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";

export const server: ServerClient = createORPCClient(
  new RPCLink({ url: new URL("/rpc", window.location.origin).href })
);
