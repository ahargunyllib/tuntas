import { createDB, runMigrations } from "@tuntas/db";
import { Pool } from "pg";

export const migrateDatabase = async (databaseUrl: string): Promise<void> => {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });

  try {
    await runMigrations(createDB(pool));
  } finally {
    await pool.end();
  }
};
