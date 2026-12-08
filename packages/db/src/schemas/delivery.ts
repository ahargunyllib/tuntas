import { index, primaryKey, uniqueIndex } from "drizzle-orm/pg-core";

import type { BusinessId, TicketId } from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { CHANNELS, id, pgTable, timestamps, timestamptz } from "./table.ts";
import type { JsonObject } from "./table.ts";

export const channelConnectionsTable = pgTable(
  "channel_connections",
  (t) => ({
    id: id("channelConnection"),
    businessId: t
      .text()
      .$type<BusinessId>()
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

export const channelRefsTable = pgTable(
  "channel_refs",
  (t) => ({
    entityType: t.text({ enum: CHANNEL_REF_ENTITIES }).notNull(),
    entityId: t.text().$type<TicketId>().notNull(),
    channel: t.text({ enum: CHANNELS }).notNull(),
    externalId: t.text().notNull(),
    ...timestamps(),
  }),
  (table) => [
    primaryKey({ columns: [table.entityType, table.entityId, table.channel] }),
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

export const outboxCommandsTable = pgTable(
  "outbox_commands",
  (t) => ({
    id: id("outboxCommand"),
    sequence: t.bigint({ mode: "number" }).generatedAlwaysAsIdentity(),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    channel: t.text({ enum: CHANNELS }).notNull(),
    kind: t.text().notNull(),
    payload: t.jsonb().$type<JsonObject>().notNull(),
    status: t.text({ enum: OUTBOX_STATUSES }).notNull().default("pending"),
    attempts: t.integer().notNull().default(0),
    availableAt: timestamptz().notNull().defaultNow(),
    lastError: t.text(),
    sentAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    index("outbox_commands_pending_idx").on(
      table.businessId,
      table.channel,
      table.status,
      table.sequence
    ),
  ]
);

export type SelectOutboxCommand = typeof outboxCommandsTable.$inferSelect;

export type InsertOutboxCommand = typeof outboxCommandsTable.$inferInsert;
