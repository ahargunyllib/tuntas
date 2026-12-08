import { implement } from "@orpc/server";
import { contract } from "@tuntas/contracts";
import type { DB } from "@tuntas/db";
import { evlog } from "evlog/orpc";
import type { EvlogOrpcContext } from "evlog/orpc";

export interface ServerDependencies {
  db: DB;
}

export type ServerContext = EvlogOrpcContext &
  ServerDependencies & { headers: Headers };

export const os = implement(contract).$context<ServerContext>().use(evlog());
