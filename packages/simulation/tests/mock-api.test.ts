import { describe, expect, it } from "vite-plus/test";

import { rumahRapiMockApi } from "../src/businesses/rumah-rapi/mock-api.ts";
import { tagihinMockApi } from "../src/businesses/tagihin/mock-api.ts";
import { createMockApiApp } from "../src/mock-api/app.ts";
import { SIMULATED_BUSINESSES } from "../src/simulated-businesses.ts";

const call = async (
  app: ReturnType<typeof createMockApiApp>,
  path: string,
  input: Record<string, string>,
  headers: Record<string, string>
) => {
  const response = await app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(input),
  });

  return { status: response.status, body: await response.text() };
};

const rumahRapi = {
  authorization: `Bearer ${rumahRapiMockApi.token}`,
};

describe("mock APIs of the Simulated Businesses", () => {
  it("gives each Business a read, a safe write, and a needs-approval tool", () => {
    for (const { mockApi } of SIMULATED_BUSINESSES) {
      const riskLevels = new Set(
        mockApi.createTools().map(({ riskLevel }) => riskLevel)
      );

      expect(riskLevels).toStrictEqual(
        new Set(["read", "safe_write", "needs_approval"])
      );
    }
  });

  it("requires a verified identity for every tool that writes", () => {
    for (const { mockApi } of SIMULATED_BUSINESSES) {
      const writesWithoutIdentity = mockApi
        .createTools()
        .filter(
          ({ riskLevel, requiresVerifiedIdentity }) =>
            riskLevel !== "read" && !requiresVerifiedIdentity
        );

      expect(writesWithoutIdentity).toStrictEqual([]);
    }
  });

  it("refuses a call without the Business's own token", async () => {
    const app = createMockApiApp([rumahRapiMockApi, tagihinMockApi]);

    const reply = await call(
      app,
      "/rumah-rapi/cek_stok_produk",
      { nama_produk: "blender" },
      { authorization: `Bearer ${tagihinMockApi.token}` }
    );

    expect(reply.status).toBe(401);
  });

  it("answers a read from its fixed data", async () => {
    const app = createMockApiApp([rumahRapiMockApi]);

    const reply = await call(
      app,
      "/rumah-rapi/cek_stok_produk",
      { nama_produk: "blender philips" },
      rumahRapi
    );

    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toStrictEqual({
      produk: [{ nama: "Blender Philips HR2115", harga: "Rp549.000", stok: 6 }],
      catatan: null,
    });
  });

  it("rejects input that doesn't match the tool's input schema", async () => {
    const app = createMockApiApp([rumahRapiMockApi]);

    const reply = await call(
      app,
      "/rumah-rapi/cek_stok_produk",
      { produk: "blender" },
      rumahRapi
    );

    expect(reply.status).toBe(400);
  });

  it("refuses a safe write without an Idempotency-Key", async () => {
    const app = createMockApiApp([rumahRapiMockApi]);

    const reply = await call(
      app,
      "/rumah-rapi/kirim_ulang_resi",
      { nomor_pesanan: "RR-20431" },
      rumahRapi
    );

    expect(reply.status).toBe(400);
  });

  it("answers a repeated safe write with the first reply", async () => {
    const app = createMockApiApp([tagihinMockApi]);

    const headers = {
      authorization: `Bearer ${tagihinMockApi.token}`,
      "idempotency-key": "run-1",
    };

    const first = await call(
      app,
      "/tagihin/kirim_ulang_faktur_pajak",
      { bulan: "2026-11" },
      headers
    );

    const repeated = await call(
      app,
      "/tagihin/kirim_ulang_faktur_pajak",
      { bulan: "2026-10" },
      headers
    );

    expect(first.status).toBe(200);
    expect(repeated).toStrictEqual(first);
  });

  it("changes its data on a write and starts again from the fixed data", async () => {
    const app = createMockApiApp([rumahRapiMockApi]);
    const order = { nomor_pesanan: "rr-20512", alasan: "Salah pilih warna" };

    const cancelled = await call(
      app,
      "/rumah-rapi/batalkan_pesanan",
      order,
      rumahRapi
    );

    const again = await call(
      app,
      "/rumah-rapi/batalkan_pesanan",
      order,
      rumahRapi
    );

    const fresh = await call(
      createMockApiApp([rumahRapiMockApi]),
      "/rumah-rapi/batalkan_pesanan",
      order,
      rumahRapi
    );

    expect([cancelled.status, again.status, fresh.status]).toStrictEqual([
      200, 409, 200,
    ]);
  });
});
