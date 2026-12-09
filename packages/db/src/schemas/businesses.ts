import { sql } from "drizzle-orm";

import { id, pgTable, timestamps } from "./table.ts";
import type { EncryptedCredentials } from "./tools.ts";

export const DEFAULT_DELAY_NOTICE =
  "Maaf, jawabannya butuh sedikit waktu lagi. Kami akan segera membalas di sini.";

export const DEFAULT_AI_UNAVAILABLE_HANDOVER =
  "Pertanyaan Anda kami teruskan ke tim kami. Seseorang akan membalas di sini secepatnya.";

export const DEFAULT_CUSTOMER_RATING_PROMPT =
  "Seberapa membantu layanan kami tadi? Pilih 1 (tidak membantu) sampai 5 (sangat membantu).";

export const businessesTable = pgTable("businesses", (t) => ({
  id: id("business"),
  name: t.text().notNull(),
  conversationIdleHours: t.integer().notNull().default(24),
  ticketNoReplyDays: t.integer().notNull().default(3),
  ticketUnclaimedMinutes: t.integer().notNull().default(30),
  lastTicketNumber: t.integer().notNull().default(1000),
  delayNotice: t.text().notNull().default(DEFAULT_DELAY_NOTICE),
  aiUnavailableHandover: t
    .text()
    .notNull()
    .default(DEFAULT_AI_UNAVAILABLE_HANDOVER),
  customerRatingPrompt: t
    .text()
    .notNull()
    .default(DEFAULT_CUSTOMER_RATING_PROMPT),
  identityEndpoint: t.text(),
  identityCredentials: t.jsonb().$type<EncryptedCredentials>(),
  identityCredentialHeaderNames: t
    .text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  ...timestamps(),
}));

export type SelectBusiness = typeof businessesTable.$inferSelect;

export type InsertBusiness = typeof businessesTable.$inferInsert;
