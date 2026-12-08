import { index } from "drizzle-orm/pg-core";

import { businessesTable } from "./businesses.ts";
import { id, pgTable, timestamptz } from "./table.ts";

/**
 * An append-only log of lifecycle events (escalated, claimed, replied, …).
 * Metrics are computed from it (docs/product.md, Trust and evaluation).
 */
export const eventsTable = pgTable(
  "events",
  (t) => ({
    id: id("event"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    // Dotted names such as "conversation.escalated" or "ticket.claimed".
    type: t.text().notNull(),
    // The record the event is about, e.g. a ticket or conversation ID.
    subjectId: t.text().notNull(),
    data: t.jsonb().$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamptz().notNull().defaultNow(),
  }),
  (table) => [
    index("events_type_idx").on(table.businessId, table.type, table.occurredAt),
    index("events_subject_idx").on(table.subjectId),
  ]
);

export type SelectEvent = typeof eventsTable.$inferSelect;
export type InsertEvent = typeof eventsTable.$inferInsert;
