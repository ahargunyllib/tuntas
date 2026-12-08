import { os, ORPCError } from "@orpc/server";
import type { SelectBusiness } from "@tuntas/db";

import type { ServerContext } from "../../orpc.ts";
import type { Executor } from "../../shared/database.ts";

export type FindConsoleBusiness = (
  db: Executor
) => Promise<SelectBusiness | undefined>;

export const findSeededBusiness: FindConsoleBusiness = async (db) =>
  await db.query.businessesTable.findFirst({
    orderBy: { createdAt: "asc", id: "asc" },
  });

export const consoleBusiness = os
  .$context<ServerContext>()
  .middleware(async ({ context, next }) => {
    const business = await context.findConsoleBusiness(context.db);

    if (business === undefined) {
      throw new ORPCError("NOT_FOUND", {
        message: "No Business has been seeded",
      });
    }

    context.log.set({ business: { id: business.id } });

    return await next({ context: { business } });
  });
