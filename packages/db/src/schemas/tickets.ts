import { index, uniqueIndex } from "drizzle-orm/pg-core";

import { businessesTable } from "./businesses.ts";
import { conversationsTable } from "./conversations.ts";
import { operatorsTable } from "./operators.ts";
import { id, pgTable, timestamps, timestamptz } from "./table.ts";

export const TICKET_STATUSES = [
  "open",
  "in_progress",
  "waiting_on_customer",
  "resolved",
  "closed",
] as const;

export const TICKET_URGENCIES = ["low", "normal", "high"] as const;

export interface HandoffSummary {
  customerWants: string;
  aiChecked: { finding: string; source: string }[];
  escalationReason: string;
  suggestedNextSteps: string[];
}

export const ticketsTable = pgTable(
  "tickets",
  (t) => ({
    id: id("ticket"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    conversationId: t
      .text()
      .notNull()
      .references(() => conversationsTable.id),
    number: t.integer().notNull(),
    status: t.text({ enum: TICKET_STATUSES }).notNull().default("open"),
    ownerId: t.text().references(() => operatorsTable.id),
    urgency: t.text({ enum: TICKET_URGENCIES }).notNull().default("normal"),
    handoffSummary: t.jsonb().$type<HandoffSummary>().notNull(),
    claimedAt: timestamptz(),
    resolvedAt: timestamptz(),
    closedAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("tickets_number_idx").on(table.businessId, table.number),
    index("tickets_conversation_idx").on(table.conversationId),
    index("tickets_queue_idx").on(
      table.businessId,
      table.status,
      table.createdAt
    ),
  ]
);

export type SelectTicket = typeof ticketsTable.$inferSelect;

export type InsertTicket = typeof ticketsTable.$inferInsert;
