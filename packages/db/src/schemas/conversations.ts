import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";

import type {
  BusinessId,
  ConversationId,
  CustomerId,
  OperatorId,
} from "../id.ts";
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

export const conversationsTable = pgTable(
  "conversations",
  (t) => ({
    id: id("conversation"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    customerId: t
      .text()
      .$type<CustomerId>()
      .notNull()
      .references(() => customersTable.id),
    channel: t.text({ enum: CUSTOMER_CHANNELS }).notNull(),
    externalChatId: t.text().notNull(),
    status: t.text({ enum: CONVERSATION_STATUSES }).notNull().default("open"),
    outcome: t.text({ enum: CONVERSATION_OUTCOMES }),
    lastMessageAt: timestamptz().notNull().defaultNow(),
    closedAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("conversations_one_open_idx")
      .on(table.customerId, table.channel)
      .where(sql`${table.status} = 'open'`),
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
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    conversationId: t
      .text()
      .$type<ConversationId>()
      .notNull()
      .references(() => conversationsTable.id),
    author: t.text({ enum: MESSAGE_AUTHORS }).notNull(),
    operatorId: t
      .text()
      .$type<OperatorId>()
      .references(() => operatorsTable.id),
    body: t.text().notNull(),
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
