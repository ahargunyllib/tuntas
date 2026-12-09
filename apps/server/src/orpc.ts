import { implement } from "@orpc/server";
import { contract } from "@tuntas/contracts";
import type { DB } from "@tuntas/db";
import { evlog } from "evlog/orpc";
import type { EvlogOrpcContext } from "evlog/orpc";

import type { FindConsoleBusiness } from "./modules/console/business.ts";
import type { OutboxRelay } from "./modules/outbox/relay.ts";
import type { ConsoleSignIn } from "./modules/sign-in/auth.ts";
import type { ToolAccess } from "./modules/tools/service.ts";

export interface ServerDependencies {
  db: DB;
  outboxRelay: OutboxRelay;
  wakeAgentRuns: (() => void) | null;
  findConsoleBusiness: FindConsoleBusiness;
  consoleSignIn: ConsoleSignIn;
  tools: ToolAccess;
}

export type ServerContext = EvlogOrpcContext &
  ServerDependencies & { headers: Headers };

export const os = implement(contract).$context<ServerContext>().use(evlog());
