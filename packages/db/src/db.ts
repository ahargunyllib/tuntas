import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";

import { relations } from "./relations.ts";

export const LOCAL_DATABASE_URL = "postgres://tuntas@localhost:5432/tuntas";

export const createDB = (pool: Pool) => drizzle({ client: pool, relations });

export type DB = ReturnType<typeof createDB>;
