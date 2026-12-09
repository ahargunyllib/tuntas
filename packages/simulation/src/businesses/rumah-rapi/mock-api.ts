import { z } from "zod";

import {
  defineMockTool,
  definePersonalMockTool,
  respondWith,
} from "../../mock-api/tool.ts";
import type { MockApi } from "../../mock-api/tool.ts";

const PRODUCTS = [
  { name: "Blender Philips HR2115", price: "Rp549.000", stock: 6 },
  { name: "Rice Cooker Miyako MCM-528", price: "Rp329.000", stock: 0 },
  { name: "Rak Piring Stainless 2 Susun", price: "Rp189.000", stock: 14 },
  { name: "Set Mangkuk Keramik isi 6", price: "Rp159.000", stock: 3 },
  { name: "Wajan Anti Lengket 28 cm", price: "Rp239.000", stock: 9 },
];

type OrderStatus =
  | "Diproses"
  | "Dikemas"
  | "Dikirim"
  | "Selesai"
  | "Dibatalkan";

const BUDI = "rr-cust-1001";
const SARI = "rr-cust-1002";

interface Order {
  number: string;
  customerRef: string;
  status: OrderStatus;
  items: string[];
  courier: string | null;
  trackingNumber: string | null;
  shippedOn: string | null;
  trackingNote: string | null;
  email: string;
}

const ORDERS: Order[] = [
  {
    number: "RR-20431",
    customerRef: BUDI,
    status: "Dikirim",
    items: ["Rak Piring Stainless 2 Susun"],
    courier: "JNE",
    trackingNumber: "JNE0012345678",
    shippedOn: "2026-12-03",
    trackingNote:
      "Paket tertahan di hub JNE Cakung karena volume kiriman tinggi. Perkiraan diantar 10 Desember 2026.",
    email: "b***i@gmail.com",
  },
  {
    number: "RR-20512",
    customerRef: SARI,
    status: "Diproses",
    items: ["Wajan Anti Lengket 28 cm"],
    courier: null,
    trackingNumber: null,
    shippedOn: null,
    trackingNote: null,
    email: "s***a@yahoo.com",
  },
  {
    number: "RR-20388",
    customerRef: BUDI,
    status: "Selesai",
    items: ["Set Mangkuk Keramik isi 6", "Blender Philips HR2115"],
    courier: "SiCepat",
    trackingNumber: "SCP004455667",
    shippedOn: "2026-11-24",
    trackingNote: "Diterima 2026-11-26",
    email: "b***i@gmail.com",
  },
];

const CANCELLABLE = new Set<OrderStatus>(["Diproses"]);

const orderNumber = z
  .string()
  .describe("Nomor pesanan, seperti RR-20431")
  .transform((value) => value.trim().toUpperCase());

const orderNotFound = (number: string) =>
  respondWith(404, { error: `Pesanan ${number} tidak ditemukan` });

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/\s+/u)
    .filter((word) => word.length > 0);

export const rumahRapiMockApi: MockApi = {
  slug: "rumah-rapi",
  token: "sim-rumah-rapi-local-token",
  customerRefs: [BUDI, SARI],
  createTools: () => {
    const orders = new Map(
      structuredClone(ORDERS).map((order) => [order.number, order])
    );

    const orderOf = (customerRef: string, number: string) => {
      const order = orders.get(number);

      return order?.customerRef === customerRef ? order : undefined;
    };

    return [
      defineMockTool({
        id: "tool_simRumahRapiStock",
        name: "cek_stok_produk",
        description:
          "Mencari produk Rumah Rapi berdasarkan nama, dengan harga dan jumlah stok saat ini.",
        input: z.object({
          nama_produk: z
            .string()
            .min(1)
            .describe("Nama produk atau sebagian namanya, seperti blender"),
        }),
        riskLevel: "read",
        respond: ({ nama_produk }) => {
          const wanted = words(nama_produk);

          const found = PRODUCTS.filter((product) => {
            const name = product.name.toLowerCase();

            return wanted.some((word) => name.includes(word));
          });

          return respondWith(200, {
            produk: found.map(({ name, price, stock }) => ({
              nama: name,
              harga: price,
              stok: stock,
            })),
            catatan:
              found.length === 0
                ? "Tidak ada produk dengan nama itu di katalog Rumah Rapi"
                : null,
          });
        },
      }),
      definePersonalMockTool({
        id: "tool_simRumahRapiOrder",
        name: "lihat_status_pesanan",
        description:
          "Melihat status pesanan, kurir, nomor resi, dan tanggal kirim sebuah pesanan.",
        input: z.object({ nomor_pesanan: orderNumber }),
        riskLevel: "read",
        respond: ({ nomor_pesanan }, customerRef) => {
          const order = orderOf(customerRef, nomor_pesanan);

          if (order === undefined) {
            return orderNotFound(nomor_pesanan);
          }

          return respondWith(200, {
            nomor_pesanan: order.number,
            status: order.status,
            barang: order.items,
            kurir: order.courier,
            nomor_resi: order.trackingNumber,
            tanggal_kirim: order.shippedOn,
            catatan_pengiriman: order.trackingNote,
          });
        },
      }),
      definePersonalMockTool({
        id: "tool_simRumahRapiResendTracking",
        name: "kirim_ulang_resi",
        description:
          "Mengirim ulang nomor resi sebuah pesanan ke email pelanggan yang terdaftar.",
        input: z.object({ nomor_pesanan: orderNumber }),
        riskLevel: "safe_write",
        respond: ({ nomor_pesanan }, customerRef) => {
          const order = orderOf(customerRef, nomor_pesanan);

          if (order === undefined) {
            return orderNotFound(nomor_pesanan);
          }

          if (order.trackingNumber === null) {
            return respondWith(409, {
              error: `Pesanan ${order.number} belum punya nomor resi`,
            });
          }

          return respondWith(200, {
            terkirim_ke: order.email,
            nomor_resi: order.trackingNumber,
          });
        },
      }),
      definePersonalMockTool({
        id: "tool_simRumahRapiCancelOrder",
        name: "batalkan_pesanan",
        description:
          "Membatalkan pesanan yang belum berstatus Dikemas. Dana dikembalikan ke metode pembayaran awal.",
        input: z.object({
          nomor_pesanan: orderNumber,
          alasan: z
            .string()
            .min(1)
            .describe("Alasan pembatalan dari pelanggan"),
        }),
        riskLevel: "needs_approval",
        respond: ({ nomor_pesanan }, customerRef) => {
          const order = orderOf(customerRef, nomor_pesanan);

          if (order === undefined) {
            return orderNotFound(nomor_pesanan);
          }

          if (!CANCELLABLE.has(order.status)) {
            return respondWith(409, {
              error: `Pesanan ${order.number} berstatus ${order.status} dan tidak bisa dibatalkan`,
            });
          }

          order.status = "Dibatalkan";

          return respondWith(200, {
            nomor_pesanan: order.number,
            status: order.status,
          });
        },
      }),
    ];
  },
};
