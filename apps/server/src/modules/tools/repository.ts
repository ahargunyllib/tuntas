import { toolCallsTable, toolsTable } from "@tuntas/db";
import type {
  BusinessId,
  InsertTool,
  InsertToolCall,
  ToolId,
} from "@tuntas/db";
import { and, eq } from "drizzle-orm";

import type { Executor } from "../../shared/database.ts";

export const findTools = async (db: Executor, businessId: BusinessId) =>
  await db.query.toolsTable.findMany({
    where: { businessId },
    orderBy: { name: "asc" },
  });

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
      and(eq(toolsTable.businessId, businessId), eq(toolsTable.id, toolId))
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
