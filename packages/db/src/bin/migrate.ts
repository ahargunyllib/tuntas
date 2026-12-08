import { Pool } from "pg";

import { createDB, LOCAL_DATABASE_URL } from "../db.ts";
import { runMigrations } from "../migrate.ts";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
  max: 1,
});

try {
  await runMigrations(createDB(pool));
  console.log("Migrations applied.");
} finally {
  await pool.end();
}
