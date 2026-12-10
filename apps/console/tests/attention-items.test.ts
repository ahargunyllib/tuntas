import { createRouterClient } from "@orpc/server";
import { describe, expect, it } from "vite-plus/test";

import {
  knowledgeWarningsItem,
  mcpToolsWithoutRiskItem,
  unclaimedTicketsItem,
} from "../src/features/attention/utils/attention-items.ts";
import { createMockRouter } from "../src/shared/lib/mock-server/router.ts";

const client = createRouterClient(createMockRouter());

describe(unclaimedTicketsItem, () => {
  it("counts only Open Tickets past the Business's Unclaimed reminder time", async () => {
    const queue = await client.console.tickets.queue();

    expect(unclaimedTicketsItem(queue, Date.now())).toMatchObject({
      count: 2,
      label: "Tickets unclaimed for more than 30 min",
      to: "/tickets",
    });
  });
});

describe(knowledgeWarningsItem, () => {
  it("counts the open Knowledge warnings, naming one in the singular", async () => {
    const { warnings } = await client.console.knowledge.list();

    expect(knowledgeWarningsItem(warnings)).toMatchObject({
      count: 1,
      label: "Knowledge warning to review",
      to: "/knowledge",
    });
  });
});

describe(mcpToolsWithoutRiskItem, () => {
  it("counts MCP tools without a risk level, leaving out those the AI can't call anyway", async () => {
    const servers = await client.console.mcpServers.list();

    expect(mcpToolsWithoutRiskItem(servers)).toMatchObject({
      count: 1,
      label: "MCP tool without a risk level, so the AI can't use it",
      to: "/tools",
    });
  });
});
