import { id, pgTable, timestamps } from "./table.ts";

export const businessesTable = pgTable("businesses", (t) => ({
  id: id("business"),
  name: t.text().notNull(),
  // A conversation closes after this many hours without a message.
  conversationIdleHours: t.integer().notNull().default(24),
  // The last ticket number given out; the next ticket gets this plus one (TCK-1001, …).
  lastTicketNumber: t.integer().notNull().default(1000),
  ...timestamps(),
}));

export type SelectBusiness = typeof businessesTable.$inferSelect;
export type InsertBusiness = typeof businessesTable.$inferInsert;
