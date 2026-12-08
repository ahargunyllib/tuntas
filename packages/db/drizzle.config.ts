import { defineConfig } from "drizzle-kit";

import { LOCAL_DATABASE_URL } from "./src/db.ts";

// Generates SQL migrations from the schema (`db:generate`). src/migrate.ts applies them.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schemas/index.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL },
});
