import { id, pgTable, timestamps } from "./table.ts";

export const businessesTable = pgTable("businesses", (t) => ({
  id: id("business"),
  name: t.text().notNull(),
  conversationIdleHours: t.integer().notNull().default(24),
  lastTicketNumber: t.integer().notNull().default(1000),
  ...timestamps(),
}));

export type SelectBusiness = typeof businessesTable.$inferSelect;

export type InsertBusiness = typeof businessesTable.$inferInsert;
