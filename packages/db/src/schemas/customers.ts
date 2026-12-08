import { uniqueIndex } from "drizzle-orm/pg-core";

import { businessesTable } from "./businesses.ts";
import { CUSTOMER_CHANNELS, id, pgTable, timestamps } from "./table.ts";

/** A person writing to a business through a customer channel. */
export const customersTable = pgTable(
  "customers",
  (t) => ({
    id: id("customer"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    channel: t.text({ enum: CUSTOMER_CHANNELS }).notNull(),
    // The person's ID in that channel, e.g. a Telegram user ID.
    externalUserId: t.text().notNull(),
    displayName: t.text().notNull(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("customers_channel_user_idx").on(
      table.businessId,
      table.channel,
      table.externalUserId
    ),
  ]
);

export type SelectCustomer = typeof customersTable.$inferSelect;
export type InsertCustomer = typeof customersTable.$inferInsert;
