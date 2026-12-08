import { RPCHandler } from "@orpc/server/fetch";
import { evlog } from "evlog/hono";
import type { EvlogVariables } from "evlog/hono";
import { Hono } from "hono";

import { signInCallbackOutcome } from "./modules/sign-in/callback-outcome.ts";
import type { ServerDependencies } from "./orpc.ts";
import { router } from "./router.ts";
import { enrichWideEvent } from "./wide-event.ts";

const RPC_PREFIX = "/rpc";
const AUTH_PREFIX = "/api/auth";

export const createApp = (dependencies: ServerDependencies) => {
  const rpc = new RPCHandler(router);
  const app = new Hono<EvlogVariables>();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.use(evlog({ enrich: enrichWideEvent }));

  const signIn = dependencies.consoleSignIn;

  if (signIn.status === "available") {
    app.on(["GET", "POST"], `${AUTH_PREFIX}/*`, async (c) => {
      const response = await signIn.handle(c.req.raw);

      if (c.req.path.startsWith(`${AUTH_PREFIX}/callback/`)) {
        const outcome = signInCallbackOutcome(response);
        c.get("log").set({ signIn: outcome });

        if (outcome.outcome !== "signed_in") {
          c.get("log").warn("Sign-in didn't finish");
        }
      }

      return response;
    });
  }

  app.all(`${RPC_PREFIX}/*`, async (c) => {
    const { matched, response } = await rpc.handle(c.req.raw, {
      prefix: RPC_PREFIX,
      context: {
        ...dependencies,
        log: c.get("log"),
        headers: c.req.raw.headers,
      },
    });

    return matched
      ? c.newResponse(response.body, response)
      : await c.notFound();
  });

  return app;
};
