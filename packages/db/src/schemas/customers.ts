import { primaryKey, uniqueIndex } from "drizzle-orm/pg-core";

import type { BusinessId, CustomerId } from "../id.ts";
import { businessesTable } from "./businesses.ts";
import {
  CUSTOMER_CHANNELS,
  id,
  pgTable,
  timestamps,
  timestamptz,
} from "./table.ts";

export const customersTable = pgTable(
  "customers",
  (t) => ({
    id: id("customer"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    channel: t.text({ enum: CUSTOMER_CHANNELS }).notNull(),
    externalUserId: t.text().notNull(),
    displayName: t.text().notNull(),
    verifiedCustomerRef: t.text(),
    verifiedAt: timestamptz(),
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

export const redeemedLinkTokensTable = pgTable(
  "redeemed_link_tokens",
  (t) => ({
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    tokenHash: t.text().notNull(),
    customerId: t
      .text()
      .$type<CustomerId>()
      .notNull()
      .references(() => customersTable.id),
    redeemedAt: timestamptz().notNull().defaultNow(),
  }),
  (table) => [primaryKey({ columns: [table.businessId, table.tokenHash] })]
);
