import { createRouterClient } from "@orpc/server";
import { describe, expect, it } from "vite-plus/test";

import { createMockRouter } from "../src/shared/lib/mock-server/router.ts";

const createClient = () => createRouterClient(createMockRouter());

describe(createMockRouter, () => {
  it("filters conversations by outcome and by part of the customer's name, like the server", async () => {
    const client = createClient();

    const escalated = await client.console.conversations.list({
      outcome: "escalated",
    });

    expect(escalated.conversations.length).toBeGreaterThan(0);
    expect(
      new Set(escalated.conversations.map(({ outcome }) => outcome))
    ).toStrictEqual(new Set(["escalated"]));

    const searched = await client.console.conversations.list({
      customerName: "SARI",
    });

    expect(
      searched.conversations.map(({ customerName }) => customerName).toSorted()
    ).toStrictEqual(["Maya Sari", "Sari Lestari"]);

    const both = await client.console.conversations.list({
      outcome: "ai_answered",
      customerName: "sari",
    });

    expect(
      both.conversations.map(({ customerName }) => customerName)
    ).toStrictEqual(["Sari Lestari"]);
  });

  it("serves seeded conversations and tickets that satisfy the contract", async () => {
    const client = createClient();
    const { conversations } = await client.console.conversations.list({});

    expect(conversations.length).toBeGreaterThan(0);

    await Promise.all(
      conversations.map(async ({ conversationId }) => {
        const found = await client.console.conversations.get({
          conversationId,
        });

        expect(found.messages).toHaveLength(found.messageCount);
      })
    );

    const ticketNumbers = conversations.flatMap(({ ticketNumber }) =>
      ticketNumber === null ? [] : [ticketNumber]
    );

    expect(ticketNumbers.length).toBeGreaterThan(0);

    const tickets = await Promise.all(
      ticketNumbers.map(
        async (ticketNumber) =>
          await client.console.tickets.get({ ticketNumber })
      )
    );

    expect(tickets.map((ticket) => ticket.ticketNumber)).toStrictEqual(
      ticketNumbers
    );
  });

  it("puts Open and In progress tickets in the queue, by urgency then oldest first", async () => {
    const queue = await createClient().console.tickets.queue();

    expect(queue.unclaimedMinutes).toBe(30);
    expect(
      queue.tickets.map(
        ({ ticketNumber, status, urgency, approvalPending }) => ({
          ticketNumber,
          status,
          urgency,
          approvalPending,
        })
      )
    ).toStrictEqual([
      {
        ticketNumber: "TCK-1004",
        status: "open",
        urgency: "high",
        approvalPending: false,
      },
      {
        ticketNumber: "TCK-1003",
        status: "in_progress",
        urgency: "normal",
        approvalPending: false,
      },
      {
        ticketNumber: "TCK-1005",
        status: "open",
        urgency: "normal",
        approvalPending: true,
      },
      {
        ticketNumber: "TCK-1006",
        status: "open",
        urgency: "low",
        approvalPending: false,
      },
    ]);
  });

  it("adds, edits, and removes Knowledge documents for later reads", async () => {
    const client = createClient();

    const created = await client.console.knowledge.create({
      title: "Returns",
      body: "  ## Returns\n\nNone.  ",
    });

    await client.console.knowledge.update({
      knowledgeDocumentId: created.knowledgeDocumentId,
      title: "Returns",
      body: "## Returns\n\n7 days.",
    });

    await expect(
      client.console.knowledge.get({
        knowledgeDocumentId: created.knowledgeDocumentId,
      })
    ).resolves.toMatchObject({
      body: "## Returns\n\n7 days.",
      sections: ["Returns"],
    });

    await client.console.knowledge.remove({
      knowledgeDocumentId: created.knowledgeDocumentId,
    });

    const { documents } = await client.console.knowledge.list();

    expect(documents.map(({ title }) => title)).not.toContain("Returns");
  });

  it("lists a seeded Knowledge warning until it is dismissed", async () => {
    const client = createClient();
    const { warnings } = await client.console.knowledge.list();

    expect(warnings.map(({ kind }) => kind)).toStrictEqual(["conflict"]);

    await client.console.knowledge.dismissWarning({
      knowledgeWarningId: warnings[0].knowledgeWarningId,
    });

    await expect(client.console.knowledge.list()).resolves.toMatchObject({
      warnings: [],
    });
  });

  it("rates an AI reply for later reads, and refuses a Customer message", async () => {
    const client = createClient();

    const {
      conversations: [summary],
    } = await client.console.conversations.list({});

    const conversationId = summary?.conversationId ?? "";

    const { messages } = await client.console.conversations.get({
      conversationId,
    });

    const reply = messages.find((message) => message.author === "ai");
    const asked = messages.find((message) => message.author === "customer");

    const rated = await client.console.conversations.rateReply({
      messageId: reply?.messageId ?? "",
      rating: "bad",
      correction: "Ongkir ke Bandung Rp15.000.",
    });

    const reread = await client.console.conversations.get({ conversationId });

    expect(
      reread.messages.find((message) => message.messageId === reply?.messageId)
    ).toMatchObject({ rating: rated });
    await expect(
      client.console.conversations.rateReply({
        messageId: asked?.messageId ?? "",
        rating: "good",
      })
    ).rejects.toMatchObject({ code: "AI_REPLY_NOT_FOUND" });
  });

  it("answers TICKET_NOT_FOUND for a ticket number it doesn't know", async () => {
    await expect(
      createClient().console.tickets.get({ ticketNumber: "TCK-9999" })
    ).rejects.toMatchObject({ code: "TICKET_NOT_FOUND", status: 404 });
  });

  it("registers, lists, and deletes tools without echoing secret values", async () => {
    const client = createClient();

    const tool = await client.console.tools.create({
      name: "check_stock",
      description: "Checks whether a product is in stock",
      inputSchema: {
        type: "object",
        properties: { sku: { type: "string" } },
        required: ["sku"],
      },
      endpoint: "https://api.example.com/stock",
      riskLevel: "read",
      secretHeaders: [{ name: "Authorization", value: "Bearer secret" }],
    });

    expect(tool).toMatchObject({
      credentialHeaderNames: ["Authorization"],
      offeredTo: "every_customer",
    });
    expect(JSON.stringify(await client.console.tools.list())).not.toContain(
      "Bearer secret"
    );

    await client.console.tools.delete({ toolId: tool.toolId });

    await expect(
      client.console.tools.delete({ toolId: tool.toolId })
    ).rejects.toMatchObject({ code: "TOOL_NOT_FOUND" });
  });

  it("answers TOOL_NAME_TAKEN for a name the Business already uses", async () => {
    const client = createClient();
    const [existing] = await client.console.tools.list();

    await expect(
      client.console.tools.create({
        name: existing?.name ?? "",
        description: "Another one",
        inputSchema: { type: "object", properties: {} },
        endpoint: "https://api.example.com/x",
        riskLevel: "read",
      })
    ).rejects.toMatchObject({ code: "TOOL_NAME_TAKEN", status: 409 });
  });

  it("replaces and removes the identity endpoint without echoing secret values", async () => {
    const client = createClient();

    const saved = await client.console.identityEndpoint.replace({
      endpoint: "https://api.example.com/tuntas/identity",
      secretHeaders: [{ name: "X-Api-Key", value: "sk-identity-1" }],
    });

    expect(saved).toStrictEqual({
      endpoint: "https://api.example.com/tuntas/identity",
      credentialHeaderNames: ["X-Api-Key"],
    });
    await expect(client.console.identityEndpoint.get()).resolves.toStrictEqual(
      saved
    );
    expect(JSON.stringify(saved)).not.toContain("sk-identity-1");

    await client.console.identityEndpoint.remove();

    await expect(client.console.identityEndpoint.get()).resolves.toBeNull();
  });

  it("answers ENDPOINT_NOT_ALLOWED for an identity endpoint that isn't https", async () => {
    await expect(
      createClient().console.identityEndpoint.replace({
        endpoint: "http://api.example.com/tuntas/identity",
      })
    ).rejects.toMatchObject({ code: "ENDPOINT_NOT_ALLOWED", status: 400 });
  });

  it("adds an MCP server whose tools start without a risk level", async () => {
    const client = createClient();

    const { server, sync } = await client.console.mcpServers.add({
      name: "Store hours",
      url: "https://hours.example.com/mcp",
      secretHeaders: [{ name: "Authorization", value: "Bearer mcp-1" }],
    });

    expect(JSON.stringify(server)).not.toContain("mcp-1");
    expect(server.tools.map(({ riskLevel }) => riskLevel)).toStrictEqual([
      null,
    ]);
    expect(sync.added).toStrictEqual(["get_store_hours"]);
    await expect(client.console.mcpServers.list()).resolves.toHaveLength(2);
  });

  it("sets an MCP tool's risk level, but not on a tool whose input it can't check", async () => {
    const client = createClient();
    const [server] = await client.console.mcpServers.list();
    const [checkable, , unchecked] = server?.tools ?? [];

    if (checkable === undefined || unchecked === undefined) {
      throw new Error("The seed has no MCP tools");
    }

    await expect(
      client.console.mcpServers.configureTool({
        toolId: checkable.toolId,
        riskLevel: "safe_write",
      })
    ).resolves.toMatchObject({
      riskLevel: "safe_write",
      offeredTo: "every_customer",
    });
    await expect(
      client.console.mcpServers.configureTool({
        toolId: unchecked.toolId,
        riskLevel: "read",
      })
    ).rejects.toMatchObject({ code: "TOOL_INPUT_UNSUPPORTED", status: 400 });
  });

  it("serves metrics that grow with the period", async () => {
    const client = createClient();
    const week = await client.console.metrics.get({ days: 7 });
    const quarter = await client.console.metrics.get({ days: 90 });

    expect(quarter.tickets.opened).toBeGreaterThan(week.tickets.opened);
    expect(week.customerRatings.asked).toBe(
      week.conversations.aiAnswered + week.conversations.escalated
    );
  });

  it("removes a knowledge-gap suggestion once it is dismissed or turned into a Q&A entry", async () => {
    const client = createClient();

    const {
      suggestions: [first, second],
    } = await client.console.knowledgeGaps.list();

    if (first === undefined || second === undefined) {
      throw new Error("The mock server should seed two suggestions.");
    }

    await client.console.knowledgeGaps.dismiss({
      knowledgeGapSuggestionId: first.knowledgeGapSuggestionId,
    });
    await client.console.qaEntries.create({
      question: second.question,
      answer: "Not yet. We only ship within Indonesia.",
      knowledgeGapSuggestionId: second.knowledgeGapSuggestionId,
    });

    const after = await client.console.knowledgeGaps.list();

    expect(after.suggestions).toStrictEqual([]);
    await expect(
      client.console.qaEntries.create({
        question: first.question,
        answer: "Yes.",
        knowledgeGapSuggestionId: first.knowledgeGapSuggestionId,
      })
    ).rejects.toMatchObject({ code: "KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND" });
  });
});
