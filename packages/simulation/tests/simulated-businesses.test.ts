import {
  businessesTable,
  createDB,
  knowledgeDocumentsTable,
  qaEntriesTable,
} from "@tuntas/db";
import { testDatabaseUrl } from "@tuntas/db/testing";
import { eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { REQUEST_PATTERNS } from "../src/schema.ts";
import { seedSimulatedBusinesses } from "../src/seed.ts";
import { SIMULATED_BUSINESSES } from "../src/simulated-businesses.ts";

const pool = new Pool({ connectionString: testDatabaseUrl(), max: 2 });
const db = createDB(pool);

const simulatedIds = SIMULATED_BUSINESSES.map(({ id }) => id);

describe("simulated Businesses", () => {
  afterAll(async () => {
    await pool.end();
  });

  it("seeds the three Businesses and their Knowledge documents once, however often it runs", async () => {
    await seedSimulatedBusinesses(db);
    await seedSimulatedBusinesses(db);

    const businesses = await db
      .select({ id: businessesTable.id, name: businessesTable.name })
      .from(businessesTable)
      .where(inArray(businessesTable.id, simulatedIds));

    const documents = await db
      .select({
        businessId: knowledgeDocumentsTable.businessId,
        body: knowledgeDocumentsTable.body,
      })
      .from(knowledgeDocumentsTable)
      .where(inArray(knowledgeDocumentsTable.businessId, simulatedIds));

    expect(businesses.map(({ name }) => name).toSorted()).toStrictEqual([
      "Klinik Sehat Sentosa",
      "Rumah Rapi",
      "Tagihin",
    ]);
    expect(
      documents.toSorted((a, b) => a.businessId.localeCompare(b.businessId))
    ).toStrictEqual(
      SIMULATED_BUSINESSES.map(({ id, knowledge }) => ({
        businessId: id,
        body: knowledge.body,
      })).toSorted((a, b) => a.businessId.localeCompare(b.businessId))
    );
  });

  it("restores a Knowledge document that was changed since the last seed", async () => {
    const [business] = SIMULATED_BUSINESSES;
    await seedSimulatedBusinesses(db);

    await db
      .update(knowledgeDocumentsTable)
      .set({ body: "" })
      .where(eq(knowledgeDocumentsTable.id, business.knowledge.id));

    await seedSimulatedBusinesses(db);

    const document = await db.query.knowledgeDocumentsTable.findFirst({
      where: { id: business.knowledge.id },
    });

    expect(document?.body).toBe(business.knowledge.body);
  });

  it("gives each Business a test scenario for every request pattern and both decisions", () => {
    for (const business of SIMULATED_BUSINESSES) {
      const covered = new Set(business.scenarios.map(({ covers }) => covers));

      const decisions = new Set(
        business.scenarios.map(({ expected }) => expected.decision)
      );

      expect(
        REQUEST_PATTERNS.filter((pattern) => !covered.has(pattern))
      ).toStrictEqual([]);
      expect(decisions).toStrictEqual(new Set(["reply", "escalate"]));
    }
  });

  it("seeds each Business's Q&A entries and restores a changed answer", async () => {
    const tagihin = SIMULATED_BUSINESSES.find(({ name }) => name === "Tagihin");
    const [entry] = tagihin?.qaEntries ?? [];

    await seedSimulatedBusinesses(db);
    await db
      .update(qaEntriesTable)
      .set({ answer: "" })
      .where(eq(qaEntriesTable.id, entry.id));
    await seedSimulatedBusinesses(db);

    await expect(
      db.query.qaEntriesTable.findFirst({ where: { id: entry.id } })
    ).resolves.toMatchObject({
      businessId: tagihin?.id,
      question: entry.question,
      answer: entry.answer,
    });
  });
});
