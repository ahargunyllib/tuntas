import type {
  KnowledgeWarning,
  McpServer,
  QueuedTicket,
} from "@tuntas/contracts";

import { isPastUnclaimedReminder } from "@/shared/lib/unclaimed-reminder";

export interface AttentionItem {
  key: "unclaimed_tickets" | "knowledge_warnings" | "mcp_tools_without_risk";
  count: number;
  label: string;
  action: string;
  to: "/tickets" | "/knowledge" | "/tools";
}

const plural = (count: number, one: string, many: string) =>
  count === 1 ? one : many;

export const unclaimedTicketsItem = (
  queue: { tickets: QueuedTicket[]; unclaimedMinutes: number },
  now: number
): AttentionItem => {
  const count = queue.tickets.filter((ticket) =>
    isPastUnclaimedReminder(ticket, queue.unclaimedMinutes, now)
  ).length;

  return {
    key: "unclaimed_tickets",
    count,
    label: `${plural(count, "Ticket", "Tickets")} unclaimed for more than ${queue.unclaimedMinutes} min`,
    action: "Open the queue",
    to: "/tickets",
  };
};

export const knowledgeWarningsItem = (
  warnings: KnowledgeWarning[]
): AttentionItem => ({
  key: "knowledge_warnings",
  count: warnings.length,
  label: `${plural(warnings.length, "Knowledge warning", "Knowledge warnings")} to review`,
  action: "Review the warnings",
  to: "/knowledge",
});

export const mcpToolsWithoutRiskItem = (
  servers: McpServer[]
): AttentionItem => {
  const count = servers
    .flatMap(({ tools }) => tools)
    .filter(
      (tool) => tool.inputSchema !== null && tool.riskLevel === null
    ).length;

  return {
    key: "mcp_tools_without_risk",
    count,
    label: `${plural(count, "MCP tool", "MCP tools")} without a risk level, so the AI can't use ${plural(count, "it", "them")}`,
    action: "Set the risk level",
    to: "/tools",
  };
};
