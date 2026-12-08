import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";

import { relations } from "./relations.ts";

/** The database of the `postgres` service in compose.yaml. */
export const LOCAL_DATABASE_URL = "postgres://tuntas@localhost:5432/tuntas";

export const createDB = (pool: Pool) => drizzle({ client: pool, relations });

export type DB = ReturnType<typeof createDB>;
