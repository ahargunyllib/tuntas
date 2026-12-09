import { uniqueIndex } from "drizzle-orm/pg-core";

import type {
  AgentRunId,
  BusinessId,
  OperatorId,
  TicketId,
  ToolId,
} from "../id.ts";
import { agentRunsTable } from "./agent-runs.ts";
import { businessesTable } from "./businesses.ts";
import { operatorsTable } from "./operators.ts";
import { id, pgTable, timestamps, timestamptz } from "./table.ts";
import { ticketsTable } from "./tickets.ts";
import { TOOL_CALL_OUTCOMES, toolsTable } from "./tools.ts";

export const APPROVAL_STATUSES = ["pending", "approved", "rejected"] as const;

export const approvalsTable = pgTable(
  "approvals",
  (t) => ({
    id: id("approval"),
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
    agentRunId: t
      .text()
      .$type<AgentRunId>()
      .notNull()
      .references(() => agentRunsTable.id),
    toolId: t
      .text()
      .$type<ToolId>()
      .references(() => toolsTable.id, { onDelete: "set null" }),
    toolName: t.text().notNull(),
    input: t
      .jsonb()
      .$type<Record<string, string | number | boolean | null>>()
      .notNull(),
    customerRef: t.text(),
    status: t.text({ enum: APPROVAL_STATUSES }).notNull().default("pending"),
    decidedBy: t
      .text()
      .$type<OperatorId>()
      .references(() => operatorsTable.id),
    decidedAt: timestamptz(),
    callOutcome: t.text({ enum: TOOL_CALL_OUTCOMES }),
    callHttpStatus: t.integer(),
    callResult: t.text(),
    callDurationMs: t.integer(),
    ...timestamps(),
  }),
  (table) => [uniqueIndex("approvals_ticket_idx").on(table.ticketId)]
);

export type SelectApproval = typeof approvalsTable.$inferSelect;

export type InsertApproval = typeof approvalsTable.$inferInsert;
