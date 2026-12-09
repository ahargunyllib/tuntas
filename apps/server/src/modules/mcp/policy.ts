import type { McpServer, McpTool } from "@tuntas/contracts";
import { TOOL_RISK_LEVELS } from "@tuntas/db";
import type { SelectTool } from "@tuntas/db";
import { z } from "zod";

import { offeredTo } from "../tools/policy.ts";
import type { McpServerWithTools } from "./service.ts";

const MODEL_TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/u;

export const isModelToolName = (name: string) => MODEL_TOOL_NAME.test(name);

const riskLevelSchema = z.enum(TOOL_RISK_LEVELS).nullable();

export const toMcpToolView = (tool: SelectTool): McpTool => {
  const riskLevel = riskLevelSchema.parse(tool.riskLevel);

  return {
    toolId: tool.id,
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    riskLevel,
    requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
    offeredTo:
      riskLevel === null || tool.inputSchema === null ? null : offeredTo(tool),
  };
};

export const toMcpServerView = ({
  server,
  tools,
}: McpServerWithTools): McpServer => ({
  mcpServerId: server.id,
  name: server.name,
  url: z.url().parse(server.url),
  credentialHeaderNames: server.credentialHeaderNames,
  syncedAt: server.syncedAt?.toISOString() ?? null,
  tools: tools.map(toMcpToolView),
});
