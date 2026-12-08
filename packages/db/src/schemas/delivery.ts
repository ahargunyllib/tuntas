import { index, primaryKey, uniqueIndex } from "drizzle-orm/pg-core";

import { businessesTable } from "./businesses.ts";
import { CHANNELS, id, pgTable, timestamps, timestamptz } from "./table.ts";

/**
 * One business on one channel, served by one bot process (ADR-006). The bot authenticates
 * with a random key; only its SHA-256 hash is stored.
 */
export const channelConnectionsTable = pgTable(
  "channel_connections",
  (t) => ({
    id: id("channelConnection"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    channel: t.text({ enum: CHANNELS }).notNull(),
    keyHash: t.text().notNull().unique(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("channel_connections_business_channel_idx").on(
      table.businessId,
      table.channel
    ),
  ]
);

export type SelectChannelConnection =
  typeof channelConnectionsTable.$inferSelect;
export type InsertChannelConnection =
  typeof channelConnectionsTable.$inferInsert;

export const CHANNEL_REF_ENTITIES = ["ticket"] as const;

/**
 * Links a Tuntas record to its counterpart in a channel, e.g. a ticket to its Discord thread.
 * The server keeps these, so the bots keep no state (ADR-003).
 */
export const channelRefsTable = pgTable(
  "channel_refs",
  (t) => ({
    entityType: t.text({ enum: CHANNEL_REF_ENTITIES }).notNull(),
    entityId: t.text().notNull(),
    channel: t.text({ enum: CHANNELS }).notNull(),
    externalId: t.text().notNull(),
    ...timestamps(),
  }),
  (table) => [
    primaryKey({ columns: [table.entityType, table.entityId, table.channel] }),
    // An operator replies in a thread, and the server looks up its ticket.
    uniqueIndex("channel_refs_external_idx").on(
      table.channel,
      table.entityType,
      table.externalId
    ),
  ]
);

export type SelectChannelRef = typeof channelRefsTable.$inferSelect;
export type InsertChannelRef = typeof channelRefsTable.$inferInsert;

export const OUTBOX_STATUSES = ["pending", "sent", "failed"] as const;

/**
 * A command for a channel adapter, stored before it is sent (ADR-003). A bot receives its
 * connection's pending commands in order, one at a time, and acknowledges each (ADR-006).
 */
export const outboxCommandsTable = pgTable(
  "outbox_commands",
  (t) => ({
    id: id("outboxCommand"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    channel: t.text({ enum: CHANNELS }).notNull(),
    kind: t.text().notNull(),
    payload: t.jsonb().$type<Record<string, unknown>>().notNull(),
    status: t.text({ enum: OUTBOX_STATUSES }).notNull().default("pending"),
    attempts: t.integer().notNull().default(0),
    // A retryable failure pushes this back; the command is not sent before it.
    availableAt: timestamptz().notNull().defaultNow(),
    lastError: t.text(),
    sentAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    // A connection's next command: pending, oldest first.
    index("outbox_commands_pending_idx").on(
      table.businessId,
      table.channel,
      table.status,
      table.createdAt
    ),
  ]
);

export type SelectOutboxCommand = typeof outboxCommandsTable.$inferSelect;
export type InsertOutboxCommand = typeof outboxCommandsTable.$inferInsert;
