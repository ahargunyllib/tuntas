import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";

import type {
  BusinessId,
  ConversationId,
  KnowledgeDocumentId,
  MessageId,
  QaEntryId,
} from "../id.ts";
import { businessesTable } from "./businesses.ts";
import { conversationsTable, messagesTable } from "./conversations.ts";
import { id, pgTable, timestamps, timestamptz } from "./table.ts";

export const AGENT_RUN_STATUSES = [
  "pending",
  "running",
  "succeeded",
  "failed",
] as const;

export const AGENT_DECISIONS = ["reply", "escalate"] as const;

export interface KnowledgeDocumentSource {
  kind: "knowledge_document";
  knowledgeDocumentId: KnowledgeDocumentId;
  title: string;
  section: string | null;
}

export interface QaEntrySource {
  kind: "qa_entry";
  qaEntryId: QaEntryId;
  question: string;
}

export type AgentRunSource = KnowledgeDocumentSource | QaEntrySource;

export const agentRunsTable = pgTable(
  "agent_runs",
  (t) => ({
    id: id("agentRun"),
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
    status: t.text({ enum: AGENT_RUN_STATUSES }).notNull().default("pending"),
    attempts: t.integer().notNull().default(0),
    nextAttemptAt: timestamptz().notNull().defaultNow(),
    answeredThrough: timestamptz().notNull(),
    model: t.text(),
    decision: t.text({ enum: AGENT_DECISIONS }),
    sources: t.jsonb().$type<AgentRunSource[]>().notNull().default([]),
    messageId: t
      .text()
      .$type<MessageId>()
      .references(() => messagesTable.id),
    inputTokens: t.integer(),
    outputTokens: t.integer(),
    reasoningTokens: t.integer(),
    cacheReadTokens: t.integer(),
    cacheWriteTokens: t.integer(),
    costUsd: t.numeric({ precision: 12, scale: 8, mode: "number" }),
    durationMs: t.integer(),
    error: t.text(),
    startedAt: timestamptz(),
    finishedAt: timestamptz(),
    ...timestamps(),
  }),
  (table) => [
    uniqueIndex("agent_runs_one_active_idx")
      .on(table.conversationId)
      .where(sql`${table.status} in ('pending', 'running')`),
    uniqueIndex("agent_runs_message_idx").on(table.messageId),
    index("agent_runs_due_idx").on(table.status, table.nextAttemptAt),
    index("agent_runs_conversation_idx").on(
      table.conversationId,
      table.createdAt
    ),
  ]
);

export type SelectAgentRun = typeof agentRunsTable.$inferSelect;

export type InsertAgentRun = typeof agentRunsTable.$inferInsert;
