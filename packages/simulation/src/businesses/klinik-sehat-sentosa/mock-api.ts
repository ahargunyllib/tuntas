import { z } from "zod";

import {
  defineMockTool,
  definePersonalMockTool,
  respondWith,
} from "../../mock-api/tool.ts";
import type { MockApi } from "../../mock-api/tool.ts";

const DAYS = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
] as const;

const SERVICES = ["umum", "gigi"] as const;

const WEEKDAYS: (typeof DAYS)[number][] = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
];

const SCHEDULE: {
  doctor: string;
  service: (typeof SERVICES)[number];
  days: (typeof DAYS)[number][];
  hours: string;
}[] = [
  {
    doctor: "dr. Rina Hapsari",
    service: "umum",
    days: WEEKDAYS,
    hours: "07.00 sampai 14.00",
  },
  {
    doctor: "dr. Yusuf Pratama",
    service: "umum",
    days: WEEKDAYS,
    hours: "14.00 sampai 21.00",
  },
  {
    doctor: "dr. Maya Lestari",
    service: "umum",
    days: ["Sabtu"],
    hours: "07.00 sampai 14.00",
  },
  {
    doctor: "drg. Fajar Nugroho",
    service: "gigi",
    days: ["Senin", "Rabu", "Jumat"],
    hours: "16.00 sampai 20.00",
  },
];

const BUDI = "RM-10234";
const DEWI = "RM-10871";

const LAB_RESULTS = [
  {
    patientRef: BUDI,
    test: "Darah lengkap",
    sampledOn: "2026-12-04",
    status: "Diproses",
    note: "Sampel diperiksa ulang karena hasil pertama tidak valid. Perkiraan keluar 2026-12-10.",
  },
];

const PHONES_ON_FILE = new Map([
  [BUDI, "0812-****-4471"],
  [DEWI, "0857-****-1290"],
]);

const APPOINTMENTS = [
  {
    number: "JT-5521",
    patientRef: BUDI,
    doctor: "dr. Rina Hapsari",
    time: "2026-12-11 09.00",
    status: "Terjadwal",
  },
];

export const klinikSehatSentosaMockApi: MockApi = {
  slug: "klinik-sehat-sentosa",
  token: "sim-klinik-sehat-sentosa-local-token",
  customerRefs: [BUDI, DEWI],
  createTools: () => {
    const appointments = new Map(
      structuredClone(APPOINTMENTS).map((appointment) => [
        appointment.number,
        appointment,
      ])
    );

    return [
      defineMockTool({
        id: "tool_simKlinikDoctorSchedule",
        name: "lihat_jadwal_dokter",
        description:
          "Melihat dokter yang praktik pada satu hari, dengan jam praktiknya.",
        input: z.object({
          hari: z.enum(DAYS).describe("Hari praktik"),
          layanan: z
            .enum(SERVICES)
            .optional()
            .describe("Dokter umum atau dokter gigi. Kosongkan untuk keduanya"),
        }),
        riskLevel: "read",
        respond: ({ hari, layanan }) => {
          const practicing = SCHEDULE.filter(
            ({ days, service }) =>
              days.includes(hari) &&
              (layanan === undefined || service === layanan)
          );

          return respondWith(200, {
            hari,
            jadwal: practicing.map(({ doctor, service, hours }) => ({
              dokter: doctor,
              layanan: service,
              jam: hours,
            })),
            catatan:
              practicing.length === 0
                ? "Tidak ada dokter yang praktik pada hari itu"
                : null,
          });
        },
      }),
      definePersonalMockTool({
        id: "tool_simKlinikLabResult",
        name: "lihat_status_hasil_lab",
        description:
          "Melihat status hasil laboratorium pasien ini: sudah keluar atau masih diproses, dan kapan keluar. Tidak berisi nilai hasilnya.",
        input: z.object({}),
        riskLevel: "read",
        respond: (_input, customerRef) => {
          const results = LAB_RESULTS.filter(
            ({ patientRef }) => patientRef === customerRef
          );

          return respondWith(200, {
            pemeriksaan: results.map(({ test, sampledOn, status, note }) => ({
              jenis: test,
              tanggal_sampel: sampledOn,
              status,
              catatan: note,
            })),
          });
        },
      }),
      definePersonalMockTool({
        id: "tool_simKlinikResendActivationCode",
        name: "kirim_ulang_kode_aktivasi",
        description:
          "Mengirim ulang kode aktivasi portal pasien ini lewat SMS ke nomor HP yang terdaftar di klinik.",
        input: z.object({}),
        riskLevel: "safe_write",
        respond: (_input, customerRef) =>
          respondWith(200, {
            terkirim_ke: PHONES_ON_FILE.get(customerRef) ?? null,
          }),
      }),
      definePersonalMockTool({
        id: "tool_simKlinikCancelAppointment",
        name: "batalkan_janji_temu",
        description:
          "Membatalkan janji temu pasien, paling lambat 2 jam sebelum jadwalnya.",
        input: z.object({
          nomor_janji: z
            .string()
            .describe("Nomor janji temu, seperti JT-5521")
            .transform((value) => value.trim().toUpperCase()),
        }),
        riskLevel: "needs_approval",
        respond: ({ nomor_janji }, customerRef) => {
          const appointment = appointments.get(nomor_janji);

          if (appointment?.patientRef !== customerRef) {
            return respondWith(404, {
              error: `Janji temu ${nomor_janji} tidak ditemukan`,
            });
          }

          if (appointment.status !== "Terjadwal") {
            return respondWith(409, {
              error: `Janji temu ${nomor_janji} berstatus ${appointment.status}`,
            });
          }

          appointment.status = "Dibatalkan";

          return respondWith(200, {
            nomor_janji: appointment.number,
            status: appointment.status,
          });
        },
      }),
    ];
  },
};
