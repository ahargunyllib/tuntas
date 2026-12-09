import { createDB, LOCAL_DATABASE_URL } from "@tuntas/db";
import { Pool } from "pg";

import { seedSimulatedBusinesses } from "../seed.ts";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
  max: 1,
});

try {
  const seeded = await seedSimulatedBusinesses(createDB(pool));

  for (const business of seeded) {
    console.log(
      `Seeded ${business.name} (${business.id}) with ${business.scenarios.length} test scenarios.`
    );
  }
} finally {
  await pool.end();
}
