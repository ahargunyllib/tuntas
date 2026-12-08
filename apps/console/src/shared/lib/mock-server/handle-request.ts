import { RPCHandler } from "@orpc/server/fetch";

import { createMockRouter } from "./router.ts";

const handler = new RPCHandler(createMockRouter());

export const handleMockRequest = async (request: Request) => {
  const { response } = await handler.handle(request, { prefix: "/rpc" });

  return response ?? new Response(null, { status: 404 });
};
