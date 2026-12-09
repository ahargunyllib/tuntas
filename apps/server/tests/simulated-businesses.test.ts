import { once } from "node:events";
import { createServer } from "node:http";

import { getRequestListener } from "@hono/node-server";
import { businessesTable, createDB, createId, toolsTable } from "@tuntas/db";
import { testDatabaseUrl } from "@tuntas/db/testing";
import { SIMULATED_BUSINESSES } from "@tuntas/simulation";
import { createMockApiApp } from "@tuntas/simulation/mock-api";
import { inArray } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { decideAsBusiness } from "../src/modules/agent-runs/service.ts";
import { createToolHttpClient } from "../src/modules/tools/http.ts";
import { prepareRunTools } from "../src/modules/tools/service.ts";
import { seedSimulation } from "../src/simulated-businesses.ts";
import { modelCallingToolThen, REPLY } from "./fake-model.ts";
import { testToolAccess } from "./tool-access.ts";

const pool = new Pool({ connectionString: testDatabaseUrl(), max: 4 });
const db = createDB(pool);
const access = testToolAccess();

const handleMockApiRequest = getRequestListener(
  createMockApiApp(SIMULATED_BUSINESSES.map(({ mockApi }) => mockApi)).fetch
);

const mockApiServer = createServer((request, response) => {
  void handleMockApiRequest(request, response);
});

const tagihin = SIMULATED_BUSINESSES.find(({ name }) => name === "Tagihin");

const mockApiUrl = () => {
  const { port } = z
    .object({ port: z.number() })
    .parse(mockApiServer.address());

  return `http://127.0.0.1:${port}`;
};

const seed = async () => {
  const seeded = await seedSimulation(db, access, mockApiUrl());

  return seeded.unwrap();
};

describe("seeding the Simulated Businesses", () => {
  beforeAll(async () => {
    mockApiServer.listen(0, "127.0.0.1");
    await once(mockApiServer, "listening");
  });

  afterAll(async () => {
    mockApiServer.close();
    await access.http[Symbol.asyncDispose]();
    await pool.end();
  });

  it("registers each mock API's tools once, however often it runs", async () => {
    await seed();
    await seed();

    const seeded = await db
      .select({
        businessId: toolsTable.businessId,
        name: toolsTable.name,
        credentialHeaderNames: toolsTable.credentialHeaderNames,
      })
      .from(toolsTable)
      .where(
        inArray(
          toolsTable.businessId,
          SIMULATED_BUSINESSES.map(({ id }) => id)
        )
      );

    for (const business of SIMULATED_BUSINESSES) {
      expect(
        seeded
          .filter(({ businessId }) => businessId === business.id)
          .map(({ name, credentialHeaderNames }) => ({
            name,
            credentialHeaderNames,
          }))
          .toSorted((left, right) => left.name.localeCompare(right.name))
      ).toStrictEqual(
        business.mockApi
          .createTools()
          .map(({ name }) => ({
            name,
            credentialHeaderNames: ["Authorization"],
          }))
          .toSorted((left, right) => left.name.localeCompare(right.name))
      );
    }
  });

  it("points each Business's identity endpoint at its Mock API, with credentials", async () => {
    await seed();

    const seeded = await db
      .select({
        endpoint: businessesTable.identityEndpoint,
        headerNames: businessesTable.identityCredentialHeaderNames,
      })
      .from(businessesTable)
      .where(
        inArray(
          businessesTable.id,
          SIMULATED_BUSINESSES.map(({ id }) => id)
        )
      );

    expect(
      seeded.toSorted((a, b) =>
        (a.endpoint ?? "").localeCompare(b.endpoint ?? "")
      )
    ).toStrictEqual(
      SIMULATED_BUSINESSES.map(({ mockApi }) => ({
        endpoint: `${mockApiUrl()}/${mockApi.slug}/identity/redeem`,
        headerNames: ["Authorization"],
      })).toSorted((a, b) => a.endpoint.localeCompare(b.endpoint))
    );
  });

  it("offers an Agent run only the tools that read data that isn't personal", async () => {
    await seed();

    const offered = await Promise.all(
      SIMULATED_BUSINESSES.map(async (business) => {
        const { tools } = await prepareRunTools(
          db,
          access,
          business.id,
          createId("agentRun"),
          null
        );

        return Object.keys(tools);
      })
    );

    expect(offered).toStrictEqual([
      ["cek_stok_produk"],
      ["cek_status_layanan"],
      ["lihat_jadwal_dokter"],
    ]);
  });

  it("calls the mock API with the seeded credentials when the AI uses a tool", async () => {
    await seed();

    if (tagihin === undefined) {
      throw new Error("Tagihin is not a Simulated Business");
    }

    const decided = await decideAsBusiness(
      db,
      modelCallingToolThen("cek_status_layanan", { komponen: "email" }, REPLY),
      access,
      {
        businessId: tagihin.id,
        verifiedCustomerRef: null,
        messages: [{ author: "customer", body: "Email lagi gangguan?" }],
      },
      new AbortController().signal
    );

    const [call] = decided.unwrap().toolCalls;

    expect(call.response).toMatchObject({
      outcome: "succeeded",
      httpStatus: 200,
    });
    expect(call.response.result).toContain("Gangguan");
  });

  it("refuses to seed without a key for the tools' credentials", async () => {
    await using http = createToolHttpClient(true);

    const seeded = await seedSimulation(
      db,
      { credentials: null, http },
      mockApiUrl()
    );

    expect(seeded.isErr() && seeded.error._tag).toBe(
      "ToolCredentialsUnavailable"
    );
  });
});
