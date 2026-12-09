import { createHash } from "node:crypto";

import type { BusinessId } from "@tuntas/db";
import { z } from "zod";

export const LINKED_REPLY =
  "Akun Anda sudah terhubung. Sekarang kami bisa membantu dengan data akun Anda di sini.";

export const NOT_LINKED_REPLY =
  "Maaf, akun Anda belum bisa dihubungkan. Tautannya mungkin sudah dipakai atau kedaluwarsa. Silakan minta tautan baru dari situs kami.";

export const hashLinkToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const identityCredentialBinding = (businessId: BusinessId) =>
  `${businessId}/identity`;

const MAX_CUSTOMER_REF_LENGTH = 200;

export const redeemedTokenSchema = z
  .string()
  .transform((text, context) => {
    try {
      return z.json().parse(JSON.parse(text));
    } catch {
      context.addIssue({ code: "custom", message: "The answer isn't JSON" });

      return z.NEVER;
    }
  })
  .pipe(
    z.object({
      customerRef: z.string().trim().min(1).max(MAX_CUSTOMER_REF_LENGTH),
    })
  );

const HTTP_CLIENT_ERROR_MIN = 400;
const HTTP_SERVER_ERROR_MIN = 500;

export const isRejection = (httpStatus: number | null) =>
  httpStatus !== null &&
  httpStatus >= HTTP_CLIENT_ERROR_MIN &&
  httpStatus < HTTP_SERVER_ERROR_MIN;
