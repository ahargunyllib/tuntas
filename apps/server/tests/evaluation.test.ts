import { createDB, parseId } from "@tuntas/db";
import { testDatabaseUrl } from "@tuntas/db/testing";
import { SIMULATED_BUSINESSES } from "@tuntas/simulation";
import type { SimulatedBusiness } from "@tuntas/simulation";
import { seedSimulatedBusinesses } from "@tuntas/simulation/seed";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { evaluateScenarios } from "../src/modules/evaluation/service.ts";
import { FAKE_COST_USD, modelAnswering } from "./fake-model.ts";
import { testToolAccess } from "./tool-access.ts";

const pool = new Pool({ connectionString: testDatabaseUrl(), max: 4 });
const db = createDB(pool);
const tools = testToolAccess();

const tagihin = SIMULATED_BUSINESSES.find(({ name }) => name === "Tagihin");

const PRICE_REPLY = {
  action: "reply",
  message: "Paket Pro Rp99.000 per bulan, dan bayar tahunan dapat diskon 20%.",
  sources: [{ ref: "D1", section: "Paket dan harga" }],
  handoff: null,
} satisfies Parameters<typeof modelAnswering>[0];

describe("scenario evaluation", () => {
  beforeAll(async () => {
    await seedSimulatedBusinesses(db);
  });

  afterAll(async () => {
    await pool.end();
    await tools.http[Symbol.asyncDispose]();
  });

  it("decides each scenario from the seeded Knowledge document and checks the decision and facts of every run", async () => {
    if (tagihin === undefined) {
      throw new Error("Tagihin is not a Simulated Business");
    }

    const model = modelAnswering(PRICE_REPLY);

    const evaluated = await evaluateScenarios(
      { db, model, tools },
      [tagihin],
      { repeat: 2, concurrency: 3, maxCostUsd: 1 },
      AbortSignal.timeout(10_000)
    );

    const report = evaluated.unwrap();

    const results = new Map(
      report.scenarios.map((result) => [result.scenarioId, result])
    );

    expect(model.doGenerateCalls).toHaveLength(tagihin.scenarios.length * 2);
    expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).toContain(
      "Pembayaran tahunan mendapat diskon 20%"
    );
    expect(results.get("pro-price-yearly")).toMatchObject({
      passed: true,
      passedRuns: 2,
    });
    expect(results.get("double-charge")?.runs[0]?.failures).toStrictEqual([
      "Expected escalate, got reply",
    ]);
    expect(report.businesses).toMatchObject([
      {
        businessName: "Tagihin",
        scenarios: tagihin.scenarios.length,
        passed: 1,
      },
    ]);
  });

  it("starts no new run once the runs so far reach the cost limit", async () => {
    if (tagihin === undefined) {
      throw new Error("Tagihin is not a Simulated Business");
    }

    const model = modelAnswering(PRICE_REPLY);

    const evaluated = await evaluateScenarios(
      { db, model, tools },
      [tagihin],
      { repeat: 1, concurrency: 1, maxCostUsd: FAKE_COST_USD * 1.5 },
      AbortSignal.timeout(10_000)
    );

    const runs = evaluated.unwrap().scenarios.flatMap((result) => result.runs);

    expect(model.doGenerateCalls).toHaveLength(2);
    expect(runs.slice(2).map(({ failures }) => failures)).toStrictEqual(
      Array.from({ length: tagihin.scenarios.length - 2 }, () => [
        `Not run: the evaluation reached its $${FAKE_COST_USD * 1.5} cost limit`,
      ])
    );
  });

  it("refuses to run when a Simulated Business was not seeded", async () => {
    const [business] = SIMULATED_BUSINESSES;

    const unseeded: SimulatedBusiness = {
      ...business,
      id: parseId("business", `biz_${crypto.randomUUID().replaceAll("-", "")}`),
      name: "Toko Hilang",
    };

    const model = modelAnswering(PRICE_REPLY);

    const evaluated = await evaluateScenarios(
      { db, model, tools },
      [unseeded],
      { repeat: 1, concurrency: 1, maxCostUsd: 1 },
      AbortSignal.timeout(10_000)
    );

    expect(evaluated.isErr() && evaluated.error.missing).toStrictEqual([
      "Toko Hilang",
    ]);
    expect(model.doGenerateCalls).toHaveLength(0);
  });
});
