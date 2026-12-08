import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";

import { businessesTable } from "./businesses.ts";
import { customersTable } from "./customers.ts";
import { operatorsTable } from "./operators.ts";
import {
  CHANNELS,
  CUSTOMER_CHANNELS,
  id,
  pgTable,
  timestamps,
  timestamptz,
} from "./table.ts";

export const CONVERSATION_STATUSES = ["open", "closed"] as const;
export const CONVERSATION_OUTCOMES = [
  "ai_answered",
  "escalated",
  "abandoned",
] as const;

/**
 * One stretch of messages between a customer and the business. It closes after the
 * business's idle time, and the customer's next message starts a new one.
 */
export const conversationsTable = pgTable(
  "conversations",
  (t) => ({
    id: id("conversation"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    customerId: t
      .text()
      .notNull()
      .references(() => customersTable.id),
    channel: t.text({ enum: CUSTOMER_CHANNELS }).notNull(),
    // Where replies go, e.g. a Telegram chat ID.
    externalChatId: t.text().notNull(),
    status: t.text({ enum: CONVERSATION_STATUSES }).notNull().default("open"),
    // Set when the conversation closes.
    outcome: t.text({ enum: CONVERSATION_OUTCOMES }),
    lastMessageAt: timestamptz().notNull().defaultNow(),
    closedAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    // At most one open conversation per customer and channel.
    uniqueIndex("conversations_one_open_idx")
      .on(table.customerId, table.channel)
      .where(sql`${table.status} = 'open'`),
    // The idle-close job looks for open conversations by their last message.
    index("conversations_status_last_message_idx").on(
      table.status,
      table.lastMessageAt
    ),
  ]
);

export type SelectConversation = typeof conversationsTable.$inferSelect;
export type InsertConversation = typeof conversationsTable.$inferInsert;

export const MESSAGE_AUTHORS = [
  "customer",
  "ai",
  "operator",
  "system",
] as const;

export const messagesTable = pgTable(
  "messages",
  (t) => ({
    id: id("message"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    conversationId: t
      .text()
      .notNull()
      .references(() => conversationsTable.id),
    author: t.text({ enum: MESSAGE_AUTHORS }).notNull(),
    // Set when the author is an operator.
    operatorId: t.text().references(() => operatorsTable.id),
    body: t.text().notNull(),
    // Where the message came from or went to, once a channel knows it.
    externalChannel: t.text({ enum: CHANNELS }),
    externalChatId: t.text(),
    externalMessageId: t.text(),
    ...timestamps(),
  }),
  (table) => [
    index("messages_conversation_idx").on(
      table.conversationId,
      table.createdAt
    ),
    // A channel may deliver the same message twice; the second one is ignored.
    uniqueIndex("messages_external_idx")
      .on(
        table.businessId,
        table.externalChannel,
        table.externalChatId,
        table.externalMessageId
      )
      .where(sql`${table.externalMessageId} is not null`),
  ]
);

export type SelectMessage = typeof messagesTable.$inferSelect;
export type InsertMessage = typeof messagesTable.$inferInsert;
