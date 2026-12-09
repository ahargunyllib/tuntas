import { mcpServersTable, toolsTable } from "@tuntas/db";
import type {
  BusinessId,
  InsertMcpServer,
  InsertTool,
  McpServerId,
  ToolId,
} from "@tuntas/db";
import { and, eq, inArray, sql } from "drizzle-orm";

import type { Executor } from "../../shared/database.ts";

export const insertMcpServerUnlessNameTaken = async (
  db: Executor,
  values: InsertMcpServer
) => {
  const [server] = await db
    .insert(mcpServersTable)
    .values(values)
    .onConflictDoNothing({
      target: [mcpServersTable.businessId, mcpServersTable.name],
    })
    .returning();

  return server;
};

export const findMcpServer = async (
  db: Executor,
  businessId: BusinessId,
  serverId: McpServerId
) => {
  const [server] = await db
    .select()
    .from(mcpServersTable)
    .where(
      and(
        eq(mcpServersTable.businessId, businessId),
        eq(mcpServersTable.id, serverId)
      )
    )
    .limit(1);

  return server;
};

export const markMcpServerSynced = async (
  db: Executor,
  serverId: McpServerId
) => {
  await db
    .update(mcpServersTable)
    .set({ syncedAt: sql`now()`, updatedAt: sql`now()` })
    .where(eq(mcpServersTable.id, serverId));
};

export const deleteMcpServer = async (
  db: Executor,
  businessId: BusinessId,
  serverId: McpServerId
) => {
  const [deleted] = await db
    .delete(mcpServersTable)
    .where(
      and(
        eq(mcpServersTable.businessId, businessId),
        eq(mcpServersTable.id, serverId)
      )
    )
    .returning({ id: mcpServersTable.id });

  return deleted;
};

export const findToolsOfMcpServer = async (
  db: Executor,
  serverId: McpServerId
) =>
  await db
    .select({ id: toolsTable.id, name: toolsTable.name })
    .from(toolsTable)
    .where(eq(toolsTable.mcpServerId, serverId));

export const insertMcpToolUnlessNameTaken = async (
  db: Executor,
  values: InsertTool
) => {
  const [tool] = await db
    .insert(toolsTable)
    .values(values)
    .onConflictDoNothing({ target: [toolsTable.businessId, toolsTable.name] })
    .returning({ id: toolsTable.id });

  return tool;
};

export const updateMcpTool = async (
  db: Executor,
  toolId: ToolId,
  values: Pick<InsertTool, "description" | "inputSchema">
) => {
  await db
    .update(toolsTable)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(toolsTable.id, toolId));
};

export const deleteMcpTools = async (db: Executor, toolIds: ToolId[]) => {
  if (toolIds.length > 0) {
    await db.delete(toolsTable).where(inArray(toolsTable.id, toolIds));
  }
};

export const findMcpTool = async (
  db: Executor,
  businessId: BusinessId,
  toolId: ToolId
) => {
  const [tool] = await db
    .select()
    .from(toolsTable)
    .where(
      and(
        eq(toolsTable.businessId, businessId),
        eq(toolsTable.id, toolId),
        eq(toolsTable.source, "mcp")
      )
    )
    .limit(1);

  return tool;
};

export const setMcpToolRules = async (
  db: Executor,
  toolId: ToolId,
  rules: Pick<InsertTool, "riskLevel" | "requiresVerifiedIdentity">
) => {
  const [tool] = await db
    .update(toolsTable)
    .set({ ...rules, updatedAt: sql`now()` })
    .where(eq(toolsTable.id, toolId))
    .returning();

  return tool;
};

export const findMcpServersOf = async (db: Executor, businessId: BusinessId) =>
  await db
    .select()
    .from(mcpServersTable)
    .where(eq(mcpServersTable.businessId, businessId))
    .orderBy(mcpServersTable.createdAt);

export const findMcpToolsOf = async (db: Executor, businessId: BusinessId) =>
  await db
    .select()
    .from(toolsTable)
    .where(
      and(eq(toolsTable.businessId, businessId), eq(toolsTable.source, "mcp"))
    )
    .orderBy(toolsTable.name);
