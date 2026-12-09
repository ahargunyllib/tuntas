import { index, uniqueIndex } from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import type {
  BusinessId,
  ConversationId,
  OperatorId,
  TicketId,
} from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { conversationsTable } from "./conversations.ts";
import { operatorsTable } from "./operators.ts";
import {
  id,
  OPERATOR_CHANNELS,
  pgTable,
  timestamps,
  timestamptz,
} from "./table.ts";

export const TICKET_STATUSES = [
  "open",
  "in_progress",
  "waiting_on_customer",
  "resolved",
  "closed",
] as const;

export const TICKET_URGENCIES = ["low", "normal", "high"] as const;

export const ESCALATION_CATEGORIES = [
  "missing_knowledge",
  "needs_action",
  "asked_for_person",
  "suspicious_request",
  "ai_unavailable",
] as const;

export interface HandoffToolCall {
  tool: string;
  input: Record<string, string | number | boolean | null>;
  outcome: "succeeded" | "failed";
  result: string;
}

export interface HandoffSummary {
  customerWants: string;
  aiChecked: { finding: string; source: string }[];
  escalationReason: string;
  suggestedNextSteps: string[];
  urgencyReason: string;
  toolCalls: HandoffToolCall[];
}

export const ticketsTable = pgTable(
  "tickets",
  (t) => ({
    id: id("ticket"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    conversationId: t
      .text()
      .$type<ConversationId>()
      .notNull()
      .references(() => conversationsTable.id),
    number: t.integer().notNull(),
    status: t.text({ enum: TICKET_STATUSES }).notNull().default("open"),
    ownerId: t
      .text()
      .$type<OperatorId>()
      .references(() => operatorsTable.id),
    urgency: t.text({ enum: TICKET_URGENCIES }).notNull().default("normal"),
    handoffSummary: t.jsonb().$type<HandoffSummary>().notNull(),
    escalationCategory: t.text({ enum: ESCALATION_CATEGORIES }),
    previousTicketId: t
      .text()
      .$type<TicketId>()
      .references((): AnyPgColumn => ticketsTable.id),
    queuedAt: timestamptz().notNull().defaultNow(),
    unclaimedReminderAt: timestamptz(),
    claimedAt: timestamptz(),
    waitingOnCustomerAt: timestamptz(),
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

export const internalNotesTable = pgTable(
  "internal_notes",
  (t) => ({
    id: id("internalNote"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    ticketId: t
      .text()
      .$type<TicketId>()
      .notNull()
      .references(() => ticketsTable.id),
    operatorId: t
      .text()
      .$type<OperatorId>()
      .notNull()
      .references(() => operatorsTable.id),
    body: t.text().notNull(),
    externalChannel: t.text({ enum: OPERATOR_CHANNELS }).notNull(),
    externalMessageId: t.text().notNull(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("internal_notes_external_idx").on(
      table.ticketId,
      table.externalChannel,
      table.externalMessageId
    ),
  ]
);

export type SelectInternalNote = typeof internalNotesTable.$inferSelect;

export type InsertInternalNote = typeof internalNotesTable.$inferInsert;
