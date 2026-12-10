import { mcpServersTable, toolCallsTable, toolsTable } from "@tuntas/db";
import type {
  BusinessId,
  InsertTool,
  InsertToolCall,
  ToolId,
} from "@tuntas/db";
import { and, asc, eq, ne } from "drizzle-orm";

import type { Executor, Transaction } from "../../shared/database.ts";

export const findHttpTools = async (db: Executor, businessId: BusinessId) =>
  await db.query.toolsTable.findMany({
    where: { businessId, source: "http" },
    orderBy: { name: "asc" },
  });

const toolsWithServers = (db: Executor) =>
  db
    .select({
      tool: toolsTable,
      server: {
        id: mcpServersTable.id,
        url: mcpServersTable.url,
        credentials: mcpServersTable.credentials,
      },
    })
    .from(toolsTable)
    .leftJoin(mcpServersTable, eq(mcpServersTable.id, toolsTable.mcpServerId));

export const findToolsWithServers = async (
  db: Executor,
  businessId: BusinessId
) =>
  await toolsWithServers(db)
    .where(eq(toolsTable.businessId, businessId))
    .orderBy(asc(toolsTable.name));

export const findToolWithServer = async (db: Executor, toolId: ToolId) => {
  const [row] = await toolsWithServers(db)
    .where(eq(toolsTable.id, toolId))
    .limit(1);

  return row;
};

export const insertToolUnlessNameTaken = async (
  db: Executor,
  values: InsertTool
) => {
  const [tool] = await db
    .insert(toolsTable)
    .values(values)
    .onConflictDoNothing({ target: [toolsTable.businessId, toolsTable.name] })
    .returning();

  return tool;
};

export const lockHttpTool = async (
  tx: Transaction,
  businessId: BusinessId,
  toolId: ToolId
) => {
  const [tool] = await tx
    .select()
    .from(toolsTable)
    .where(
      and(
        eq(toolsTable.businessId, businessId),
        eq(toolsTable.id, toolId),
        eq(toolsTable.source, "http")
      )
    )
    .for("update");

  return tool;
};

export const isToolNameTakenByAnother = async (
  db: Executor,
  businessId: BusinessId,
  toolId: ToolId,
  name: string
) => {
  const [other] = await db
    .select({ id: toolsTable.id })
    .from(toolsTable)
    .where(
      and(
        eq(toolsTable.businessId, businessId),
        eq(toolsTable.name, name),
        ne(toolsTable.id, toolId)
      )
    )
    .limit(1);

  return other !== undefined;
};

export const updateHttpTool = async (
  db: Executor,
  businessId: BusinessId,
  toolId: ToolId,
  values: InsertTool
) => {
  const [tool] = await db
    .update(toolsTable)
    .set({
      name: values.name,
      description: values.description,
      inputSchema: values.inputSchema,
      endpoint: values.endpoint,
      credentials: values.credentials,
      credentialHeaderNames: values.credentialHeaderNames,
      riskLevel: values.riskLevel,
      requiresVerifiedIdentity: values.requiresVerifiedIdentity,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(toolsTable.businessId, businessId),
        eq(toolsTable.id, toolId),
        eq(toolsTable.source, "http")
      )
    )
    .returning();

  return tool;
};

export const upsertTool = async (db: Executor, values: InsertTool) => {
  const [tool] = await db
    .insert(toolsTable)
    .values(values)
    .onConflictDoUpdate({
      target: toolsTable.id,
      set: {
        name: values.name,
        description: values.description,
        inputSchema: values.inputSchema,
        endpoint: values.endpoint,
        credentials: values.credentials,
        credentialHeaderNames: values.credentialHeaderNames,
        riskLevel: values.riskLevel,
        requiresVerifiedIdentity: values.requiresVerifiedIdentity,
        updatedAt: new Date(),
      },
    })
    .returning();

  return tool;
};

export const deleteTool = async (
  db: Executor,
  businessId: BusinessId,
  toolId: ToolId
) => {
  const [deleted] = await db
    .delete(toolsTable)
    .where(
      and(
        eq(toolsTable.businessId, businessId),
        eq(toolsTable.id, toolId),
        eq(toolsTable.source, "http")
      )
    )
    .returning({ id: toolsTable.id });

  return deleted;
};

export const insertToolCalls = async (
  db: Executor,
  calls: InsertToolCall[]
) => {
  if (calls.length > 0) {
    await db.insert(toolCallsTable).values(calls);
  }
};
