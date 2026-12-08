import { createDB } from "@tuntas/db";
import { Pool } from "pg";

import { issueConnectionKeys } from "./modules/channel-connections/service.ts";
import { findSeededBusiness } from "./modules/console/business.ts";

export const issueConsoleBusinessKeys = async (
  databaseUrl: string,
  businessName: string | undefined
) => {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });

  try {
    return await issueConnectionKeys(createDB(pool), {
      businessName,
      findBusiness: findSeededBusiness,
    });
  } finally {
    await pool.end();
  }
};
