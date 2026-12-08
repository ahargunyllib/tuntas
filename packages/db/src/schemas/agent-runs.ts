import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";

import { businessesTable } from "./businesses.ts";
import { conversationsTable } from "./conversations.ts";
import { id, pgTable, timestamps, timestamptz } from "./table.ts";

export const AGENT_RUN_STATUSES = [
  "pending",
  "running",
  "succeeded",
  "failed",
] as const;
export const AGENT_DECISIONS = ["reply", "escalate"] as const;

/**
 * One AI turn for one conversation (ADR-008). A run that didn't finish starts again;
 * a failed attempt waits until `nextAttemptAt`.
 */
export const agentRunsTable = pgTable(
  "agent_runs",
  (t) => ({
    id: id("agentRun"),
    businessId: t
      .text()
      .notNull()
      .references(() => businessesTable.id),
    conversationId: t
      .text()
      .notNull()
      .references(() => conversationsTable.id),
    status: t.text({ enum: AGENT_RUN_STATUSES }).notNull().default("pending"),
    attempts: t.integer().notNull().default(0),
    nextAttemptAt: timestamptz().notNull().defaultNow(),
    // The newest customer message this run answers; later ones need another run.
    answeredThrough: timestamptz().notNull(),
    model: t.text(),
    decision: t.text({ enum: AGENT_DECISIONS }),
    inputTokens: t.integer(),
    outputTokens: t.integer(),
    costUsd: t.numeric({ precision: 12, scale: 8, mode: "number" }),
    durationMs: t.integer(),
    error: t.text(),
    startedAt: timestamptz(),
    finishedAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    // At most one unfinished run per conversation.
    uniqueIndex("agent_runs_one_active_idx")
      .on(table.conversationId)
      .where(sql`${table.status} in ('pending', 'running')`),
    // The worker picks pending runs whose next attempt is due.
    index("agent_runs_due_idx").on(table.status, table.nextAttemptAt),
    index("agent_runs_conversation_idx").on(
      table.conversationId,
      table.createdAt
    ),
  ]
);

export type SelectAgentRun = typeof agentRunsTable.$inferSelect;
export type InsertAgentRun = typeof agentRunsTable.$inferInsert;
