import { uniqueIndex } from "drizzle-orm/pg-core";

import { businessesTable } from "./businesses.ts";
import { id, OPERATOR_CHANNELS, pgTable, timestamps } from "./table.ts";

/** A person on the business's support team. Created the first time they claim a ticket. */
export const operatorsTable = pgTable(
  "operators",
  (t) => ({
    id: id("operator"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    channel: t.text({ enum: OPERATOR_CHANNELS }).notNull(),
    // The person's ID in that channel, e.g. a Discord user ID.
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
