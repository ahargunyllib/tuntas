import { z } from "zod";

import {
  defineMockTool,
  definePersonalMockTool,
  respondWith,
} from "../../mock-api/tool.ts";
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

const USAHAKU = "tg-acc-0017";
const KOPI_SENJA = "tg-acc-0018";

const INVOICES = [
  {
    number: "INV-0042",
    accountRef: USAHAKU,
    status: "Draf",
    client: "CV Maju Jaya",
    total: "Rp4.500.000",
    note: "Pengiriman gagal: alamat email klien tidak valid (majujaya@gmial.com)",
  },
  {
    number: "INV-0041",
    accountRef: USAHAKU,
    status: "Lunas",
    client: "PT Sinar Abadi",
    total: "Rp2.750.000",
    note: null,
  },
];

const ACCOUNTS: {
  ref: string;
  plan: (typeof PLANS)[number];
  ownerEmail: string;
}[] = [
  { ref: USAHAKU, plan: "Pro", ownerEmail: "p***k@usahaku.co.id" },
  { ref: KOPI_SENJA, plan: "Gratis", ownerEmail: "h***o@kopisenja.id" },
];

const invoiceNumber = z
  .string()
  .describe("Nomor invoice, seperti INV-0042")
  .transform((value) => value.trim().toUpperCase());

export const tagihinMockApi: MockApi = {
  slug: "tagihin",
  token: "sim-tagihin-local-token",
  customerRefs: ACCOUNTS.map(({ ref }) => ref),
  createTools: () => {
    const accounts = new Map(
      structuredClone(ACCOUNTS).map((account) => [account.ref, account])
    );

    const accountOf = (ref: string) => {
      const account = accounts.get(ref);

      if (account === undefined) {
        throw new Error(`No Tagihin account ${ref}`);
      }

      return account;
    };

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
        respond: ({ komponen }) =>
          respondWith(200, {
            layanan: SERVICE_STATUS.flatMap(({ component, status, note }) =>
              komponen === undefined || component === komponen
                ? [{ komponen: component, status, keterangan: note }]
                : []
            ),
          }),
      }),
      definePersonalMockTool({
        id: "tool_simTagihinInvoice",
        name: "lihat_invoice",
        description:
          "Melihat status, klien, total, dan catatan pengiriman sebuah invoice milik pelanggan.",
        input: z.object({ nomor_invoice: invoiceNumber }),
        riskLevel: "read",
        respond: ({ nomor_invoice }, customerRef) => {
          const invoice = INVOICES.find(
            ({ number, accountRef }) =>
              number === nomor_invoice && accountRef === customerRef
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
      definePersonalMockTool({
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
        respond: ({ bulan }, customerRef) =>
          respondWith(200, {
            bulan,
            terkirim_ke: accountOf(customerRef).ownerEmail,
          }),
      }),
      definePersonalMockTool({
        id: "tool_simTagihinChangePlan",
        name: "ubah_paket",
        description:
          "Mengganti paket langganan. Naik paket langsung berlaku; turun paket berlaku mulai periode berikutnya.",
        input: z.object({
          paket_baru: z.enum(PLANS).describe("Paket tujuan"),
        }),
        riskLevel: "needs_approval",
        respond: ({ paket_baru }, customerRef) => {
          const account = accountOf(customerRef);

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
