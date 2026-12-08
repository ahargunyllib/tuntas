import { sql } from "drizzle-orm";
import { Pool } from "pg";

import { createDB, runMigrations } from "../src/index.ts";
import {
  createTestDatabaseIfMissing,
  testDatabaseUrl,
} from "../src/testing.ts";

const resetTestDatabase = async () => {
  const databaseUrl = testDatabaseUrl();
  await createTestDatabaseIfMissing(databaseUrl);

  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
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
