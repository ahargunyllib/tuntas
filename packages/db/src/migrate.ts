import { fileURLToPath } from "node:url";

import { migrate } from "drizzle-orm/node-postgres/migrator";

import type { DB } from "./db.ts";

export const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../migrations", import.meta.url)
);

export const runMigrations = async (
  db: DB,
  migrationsFolder = MIGRATIONS_FOLDER
): Promise<void> => {
  const failure = await migrate(db, { migrationsFolder });

  if (failure) {
    throw new Error(`Migrations failed: ${JSON.stringify(failure)}`);
  }
};
