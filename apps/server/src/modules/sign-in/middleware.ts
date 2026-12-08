import { os, ORPCError } from "@orpc/server";

import type { ServerContext } from "../../orpc.ts";
import { findBusinessAdmin, signInLogFields } from "./service.ts";

export const signedInBusinessAdmin = os
  .$context<ServerContext>()
  .middleware(async ({ context, next }) => {
    const found = await findBusinessAdmin(
      context.consoleSignIn,
      context.headers
    );

    context.log.set({ signIn: signInLogFields(found) });

    if (found.status !== "signed_in") {
      throw new ORPCError("UNAUTHORIZED");
    }

    return await next({
      context: { businessAdmin: found.businessAdmin },
    });
  });
