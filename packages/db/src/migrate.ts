import { fileURLToPath } from "node:url";

import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

import { createDB, LOCAL_DATABASE_URL } from "./db.ts";
import type { DB } from "./db.ts";

export const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../migrations", import.meta.url)
);

/** Applies every migration in `migrations/` that the database hasn't run yet. */
export const runMigrations = async (
  db: DB,
  migrationsFolder = MIGRATIONS_FOLDER
): Promise<void> => {
  const failure = await migrate(db, { migrationsFolder });
  if (failure) {
    throw new Error(`Migrations failed: ${JSON.stringify(failure)}`);
  }
};

// `db:migrate` runs this file directly.
if (import.meta.main) {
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
}
