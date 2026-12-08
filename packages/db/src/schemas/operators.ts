import { uniqueIndex } from "drizzle-orm/pg-core";

import type { BusinessId } from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { id, OPERATOR_CHANNELS, pgTable, timestamps } from "./table.ts";

export const operatorsTable = pgTable(
  "operators",
  (t) => ({
    id: id("operator"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    channel: t.text({ enum: OPERATOR_CHANNELS }).notNull(),
    externalUserId: t.text().notNull(),
    displayName: t.text().notNull(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("operators_channel_user_idx").on(
      table.businessId,
      table.channel,
      table.externalUserId
    ),
  ]
);

export type SelectOperator = typeof operatorsTable.$inferSelect;

export type InsertOperator = typeof operatorsTable.$inferInsert;
