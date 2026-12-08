import { index } from "drizzle-orm/pg-core";

import type { BusinessId } from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { id, pgTable, timestamptz } from "./table.ts";
import type { JsonObject } from "./table.ts";

export const eventsTable = pgTable(
  "events",
  (t) => ({
    id: id("event"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    type: t.text().notNull(),
    subjectId: t.text().notNull(),
    data: t.jsonb().$type<JsonObject>().notNull().default({}),
    occurredAt: timestamptz().notNull().defaultNow(),
  }),
  (table) => [
    index("events_type_idx").on(table.businessId, table.type, table.occurredAt),
    index("events_subject_idx").on(table.subjectId),
  ]
);

export type SelectEvent = typeof eventsTable.$inferSelect;

export type InsertEvent = typeof eventsTable.$inferInsert;
