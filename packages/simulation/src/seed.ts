import { businessesTable, knowledgeDocumentsTable } from "@tuntas/db";
import type { DB } from "@tuntas/db";
import { sql } from "drizzle-orm";

import { SIMULATED_BUSINESSES } from "./simulated-businesses.ts";

export const seedSimulatedBusinesses = async (db: DB) =>
  await db.transaction(async (tx) => {
    await tx
      .insert(businessesTable)
      .values(SIMULATED_BUSINESSES.map(({ id, name }) => ({ id, name })))
      .onConflictDoUpdate({
        target: businessesTable.id,
        set: { name: sql`excluded.name` },
      });

    await tx
      .insert(knowledgeDocumentsTable)
      .values(
        SIMULATED_BUSINESSES.map(({ id, knowledge }) => ({
          id: knowledge.id,
          businessId: id,
          title: knowledge.title,
          body: knowledge.body,
        }))
      )
      .onConflictDoUpdate({
        target: knowledgeDocumentsTable.id,
        set: { title: sql`excluded.title`, body: sql`excluded.body` },
      });

    return SIMULATED_BUSINESSES;
  });
