import { sql } from "drizzle-orm";
import { Pool } from "pg";

import { createDB, runMigrations } from "../src/index.ts";

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://tuntas@localhost:5432/tuntas_test";

const resetTestDatabase = async () => {
  const pool = new Pool({ connectionString: TEST_DATABASE_URL, max: 1 });
  const db = createDB(pool);

  try {
    await db.execute(sql`drop schema if exists drizzle cascade`);
    await db.execute(sql`drop schema if exists public cascade`);
    await db.execute(sql`create schema public`);
    await runMigrations(db);
  } finally {
    await pool.end();
  }
};

export default resetTestDatabase;
