import type { McpSync, McpTool } from "@tuntas/contracts";

import { aiUseOf } from "./risk-levels";

interface McpAiUse {
  title: string;
  note: string | null;
  variant: "resolved" | "active" | "muted";
}

export const UNSUPPORTED_INPUT_NOTE =
  "Its input isn't a flat list of fields, so Tuntas can't check it and the AI can't call it.";

export const mcpAiUseOf = (tool: McpTool): McpAiUse => {
  if (tool.inputSchema === null) {
    return {
      title: "Not offered",
      note: UNSUPPORTED_INPUT_NOTE,
      variant: "muted",
    };
  }

  if (tool.riskLevel === null || tool.offeredTo === null) {
    return {
      title: "Not offered",
      note: "Set a risk level so the AI can use it.",
      variant: "muted",
    };
  }

  const { title, note, variant } = aiUseOf({
    riskLevel: tool.riskLevel,
    offeredTo: tool.offeredTo,
  });

  return { title, note, variant };
};

const countOf = (count: number, what: string) =>
  `${String(count)} ${what}${count === 1 ? "" : "s"}`;

export const syncSummary = (sync: McpSync) => {
  const changes = [
    sync.added.length > 0
      ? `${countOf(sync.added.length, "tool")} added`
      : null,
    sync.removed.length > 0
      ? `${countOf(sync.removed.length, "tool")} removed`
      : null,
  ].filter((change) => change !== null);

  const notes = [
    changes.length === 0
      ? "No tools added or removed."
      : `${changes.join(", ")}.`,
    sync.skipped.length > 0
      ? `Skipped ${sync.skipped.map(({ name }) => name).join(", ")}: the name is already used or isn't one the AI can take.`
      : null,
    sync.added.length > 0
      ? "Set a risk level on each new tool so the AI can use it."
      : null,
  ].filter((note) => note !== null);

  return notes.join(" ");
};
