import { createDB } from "@tuntas/db";
import { Pool } from "pg";

import { createBusinessWithConnections } from "./modules/channel-connections/service.ts";

const SEED_BUSINESS_NAME = "Toko Contoh";

export const seedDatabase = async (databaseUrl: string) => {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });

  try {
    const { business, telegram, discord } = await createBusinessWithConnections(
      createDB(pool),
      SEED_BUSINESS_NAME
    );

    return {
      businessId: business.id,
      keys: { telegram: telegram.key, discord: discord.key },
    };
  } finally {
    await pool.end();
  }
};
