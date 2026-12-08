import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { ServerClient } from "@tuntas/contracts";

const link = new RPCLink({ url: new URL("/rpc", window.location.origin).href });

export const client: ServerClient = createORPCClient(link);

/** Query and mutation options for TanStack Query, typed by the contract. */
export const orpc = createTanstackQueryUtils(client);
