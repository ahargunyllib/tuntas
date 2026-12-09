import { z } from "zod";

import { defineMockTool, respondWith } from "../../mock-api/tool.ts";
import type { MockApi } from "../../mock-api/tool.ts";

const COMPONENTS = ["email", "whatsapp", "pembayaran", "dasbor"] as const;

const SERVICE_STATUS: {
  component: (typeof COMPONENTS)[number];
  status: "Normal" | "Gangguan";
  note: string | null;
}[] = [
  {
    component: "email",
    status: "Gangguan",
    note: "Sejak pukul 08.10 WIB, pengiriman invoice lewat email tertunda. Invoice tetap tersimpan dan terkirim otomatis setelah layanan pulih. Perkiraan pulih pukul 12.00 WIB.",
  },
  { component: "whatsapp", status: "Normal", note: null },
  { component: "pembayaran", status: "Normal", note: null },
  { component: "dasbor", status: "Normal", note: null },
];

const PLANS = ["Gratis", "Pro", "Bisnis"] as const;

const INVOICES = [
  {
    number: "INV-0042",
    status: "Draf",
    client: "CV Maju Jaya",
    total: "Rp4.500.000",
    note: "Pengiriman gagal: alamat email klien tidak valid (majujaya@gmial.com)",
  },
  {
    number: "INV-0041",
    status: "Lunas",
    client: "PT Sinar Abadi",
    total: "Rp2.750.000",
    note: null,
  },
];

const ACCOUNT = {
  plan: "Pro" as (typeof PLANS)[number],
  ownerEmail: "p***k@usahaku.co.id",
};

const invoiceNumber = z
  .string()
  .describe("Nomor invoice, seperti INV-0042")
  .transform((value) => value.trim().toUpperCase());

export const tagihinMockApi: MockApi = {
  slug: "tagihin",
  token: "sim-tagihin-local-token",
  createTools: () => {
    const account = structuredClone(ACCOUNT);

    return [
      defineMockTool({
        id: "tool_simTagihinServiceStatus",
        name: "cek_status_layanan",
        description:
          "Melihat apakah layanan Tagihin (email, WhatsApp, pembayaran, dasbor) sedang normal atau mengalami gangguan.",
        input: z.object({
          komponen: z
            .enum(COMPONENTS)
            .optional()
            .describe("Bagian layanan yang dicek. Kosongkan untuk semua"),
        }),
        riskLevel: "read",
        requiresVerifiedIdentity: false,
        respond: ({ komponen }) =>
          respondWith(200, {
            layanan: SERVICE_STATUS.flatMap(({ component, status, note }) =>
              komponen === undefined || component === komponen
                ? [{ komponen: component, status, keterangan: note }]
                : []
            ),
          }),
      }),
      defineMockTool({
        id: "tool_simTagihinInvoice",
        name: "lihat_invoice",
        description:
          "Melihat status, klien, total, dan catatan pengiriman sebuah invoice milik pelanggan.",
        input: z.object({ nomor_invoice: invoiceNumber }),
        riskLevel: "read",
        requiresVerifiedIdentity: true,
        respond: ({ nomor_invoice }) => {
          const invoice = INVOICES.find(
            ({ number }) => number === nomor_invoice
          );

          if (invoice === undefined) {
            return respondWith(404, {
              error: `Invoice ${nomor_invoice} tidak ditemukan`,
            });
          }

          return respondWith(200, {
            nomor_invoice: invoice.number,
            status: invoice.status,
            klien: invoice.client,
            total: invoice.total,
            catatan: invoice.note,
          });
        },
      }),
      defineMockTool({
        id: "tool_simTagihinResendTaxInvoice",
        name: "kirim_ulang_faktur_pajak",
        description:
          "Mengirim ulang faktur pajak langganan untuk satu bulan ke email pemilik akun.",
        input: z.object({
          bulan: z
            .string()
            .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/u)
            .describe("Bulan tagihan dalam format YYYY-MM, seperti 2026-11"),
        }),
        riskLevel: "safe_write",
        requiresVerifiedIdentity: true,
        respond: ({ bulan }) =>
          respondWith(200, { bulan, terkirim_ke: account.ownerEmail }),
      }),
      defineMockTool({
        id: "tool_simTagihinChangePlan",
        name: "ubah_paket",
        description:
          "Mengganti paket langganan. Naik paket langsung berlaku; turun paket berlaku mulai periode berikutnya.",
        input: z.object({
          paket_baru: z.enum(PLANS).describe("Paket tujuan"),
        }),
        riskLevel: "needs_approval",
        requiresVerifiedIdentity: true,
        respond: ({ paket_baru }) => {
          if (paket_baru === account.plan) {
            return respondWith(409, {
              error: `Akun sudah memakai paket ${paket_baru}`,
            });
          }

          const upgrade =
            PLANS.indexOf(paket_baru) > PLANS.indexOf(account.plan);

          const previous = account.plan;
          account.plan = paket_baru;

          return respondWith(200, {
            paket_lama: previous,
            paket_baru,
            berlaku: upgrade ? "sekarang" : "periode tagihan berikutnya",
          });
        },
      }),
    ];
  },
};
