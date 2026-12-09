import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";

import type { AgentRunId, BusinessId, ToolId } from "../id.ts";
import { agentRunsTable } from "./agent-runs.ts";
import { businessesTable } from "./businesses.ts";
import { id, pgTable, timestamps } from "./table.ts";

export const TOOL_RISK_LEVELS = [
  "read",
  "safe_write",
  "needs_approval",
] as const;

export interface ToolInputSchemaDefinition {
  type: "object";
  properties: Record<
    string,
    {
      type: "string" | "number" | "integer" | "boolean";
      description?: string | undefined;
      enum?: string[] | undefined;
    }
  >;
  required: string[];
}

export interface EncryptedCredentials {
  keyId: string;
  iv: string;
  authTag: string;
  ciphertext: string;
}

export const toolsTable = pgTable(
  "tools",
  (t) => ({
    id: id("tool"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    name: t.text().notNull(),
    description: t.text().notNull(),
    inputSchema: t.jsonb().$type<ToolInputSchemaDefinition>().notNull(),
    endpoint: t.text().notNull(),
    credentials: t.jsonb().$type<EncryptedCredentials>(),
    credentialHeaderNames: t
      .text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    riskLevel: t.text({ enum: TOOL_RISK_LEVELS }).notNull(),
    requiresVerifiedIdentity: t.boolean().notNull().default(false),
    ...timestamps(),
  }),
  (table) => [uniqueIndex("tools_name_idx").on(table.businessId, table.name)]
);

export type SelectTool = typeof toolsTable.$inferSelect;

export type InsertTool = typeof toolsTable.$inferInsert;

export const TOOL_CALL_OUTCOMES = ["succeeded", "failed"] as const;

export const toolCallsTable = pgTable(
  "tool_calls",
  (t) => ({
    id: id("toolCall"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    agentRunId: t
      .text()
      .$type<AgentRunId>()
      .notNull()
      .references(() => agentRunsTable.id),
    attempt: t.integer().notNull(),
    toolId: t
      .text()
      .$type<ToolId>()
      .references(() => toolsTable.id, { onDelete: "set null" }),
    toolName: t.text().notNull(),
    input: t
      .jsonb()
      .$type<Record<string, string | number | boolean | null>>()
      .notNull(),
    outcome: t.text({ enum: TOOL_CALL_OUTCOMES }).notNull(),
    httpStatus: t.integer(),
    result: t.text().notNull(),
    durationMs: t.integer().notNull(),
    ...timestamps(),
  }),
  (table) => [
    index("tool_calls_agent_run_idx").on(table.agentRunId, table.createdAt),
  ]
);

export type SelectToolCall = typeof toolCallsTable.$inferSelect;

export type InsertToolCall = typeof toolCallsTable.$inferInsert;
