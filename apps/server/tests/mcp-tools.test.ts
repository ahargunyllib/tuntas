import {
  businessesTable,
  conversationsTable,
  customersTable,
  mcpServersTable,
  messagesTable,
  toolCallsTable,
  toolsTable,
} from "@tuntas/db";
import type { BusinessId } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import {
  addMcpServer,
  configureMcpTool,
  removeMcpServer,
  syncMcpServer,
} from "../src/modules/mcp/service.ts";
import type { NewMcpServer } from "../src/modules/mcp/service.ts";
import {
  callApprovedTool,
  findRunnableTool,
  registerTool,
} from "../src/modules/tools/service.ts";
import {
  businessToolsOffered,
  modelCallingToolThen,
  REPLY,
} from "./fake-model.ts";
import { createHarness } from "./harness.ts";
import { startStubMcpServer } from "./stub-mcp-server.ts";
import type { StubMcpTool } from "./stub-mcp-server.ts";

initLogger({ silent: true, drain: () => {} });

const { db, outboxRelay, tools, consoleClientFor, close } = createHarness();

const settings = {
  quietMs: 0,
  runTimeoutMs: 5000,
  retryDelaysMs: [3_600_000, 3_600_000],
};

const ORDER_INPUT = { orderNumber: "RR-20431" };

const trackOrder: StubMcpTool = {
  name: "track_order",
  description: "Looks up an order's shipping status",
  inputSchema: z.object({ orderNumber: z.string() }),
  reply: { text: "RR-20431: shipped with JNE" },
};

const updateAddress: StubMcpTool = {
  name: "update_address",
  description: "Changes the delivery address of an order",
  inputSchema: z.object({
    orderNumber: z.string(),
    address: z.object({ street: z.string(), city: z.string() }),
  }),
  reply: { text: "Address changed" },
};

const signal = () => new AbortController().signal;

const seedConversation = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Rumah Rapi" })
    .returning();

  const [customer] = await db
    .insert(customersTable)
    .values({
      businessId: business.id,
      channel: "telegram",
      externalUserId: crypto.randomUUID(),
      displayName: "Rina",
    })
    .returning();

  const [conversation] = await db
    .insert(conversationsTable)
    .values({
      businessId: business.id,
      customerId: customer.id,
      channel: "telegram",
      externalChatId: `chat-${crypto.randomUUID()}`,
    })
    .returning();

  await db.insert(messagesTable).values({
    businessId: business.id,
    conversationId: conversation.id,
    author: "customer",
    body: "Pesanan RR-20431 saya sudah sampai mana?",
    createdAt: new Date(Date.now() - 10_000),
  });

  return { business, conversation };
};

const serverAt = (url: string): NewMcpServer => ({
  name: "Order system",
  url,
  secretHeaders: [{ name: "Authorization", value: "Bearer mcp-secret" }],
});

const add = async (businessId: BusinessId, server: NewMcpServer) => {
  const added = await addMcpServer(db, tools, businessId, server, signal());

  return added.unwrap();
};

const toolsOf = async (businessId: BusinessId) =>
  await db
    .select({
      id: toolsTable.id,
      name: toolsTable.name,
      source: toolsTable.source,
      riskLevel: toolsTable.riskLevel,
      inputSchema: toolsTable.inputSchema,
    })
    .from(toolsTable)
    .where(eq(toolsTable.businessId, businessId))
    .orderBy(toolsTable.name);

const toolIdOf = async (businessId: BusinessId, name: string) => {
  const found = await toolsOf(businessId);
  const tool = found.find((candidate) => candidate.name === name);

  if (tool === undefined) {
    throw new Error(`No tool ${name}`);
  }

  return tool.id;
};

const allowRead = async (businessId: BusinessId, name: string) => {
  const configured = await configureMcpTool(
    db,
    businessId,
    await toolIdOf(businessId, name),
    { riskLevel: "read", requiresVerifiedIdentity: false }
  );

  return configured.unwrap();
};

describe("tools from a Business's MCP server", () => {
  afterAll(async () => {
    await close();
  });

  it("stores the listed tools without a risk level and reports the ones it can't check", async () => {
    await using stub = await startStubMcpServer([trackOrder, updateAddress]);
    const { business } = await seedConversation();

    const { server, sync } = await add(business.id, serverAt(stub.url));

    expect(sync).toStrictEqual({
      added: ["track_order", "update_address"],
      updated: [],
      removed: [],
      skipped: [],
      unsupported: ["update_address"],
    });
    expect(server.credentialHeaderNames).toStrictEqual(["Authorization"]);
    expect(JSON.stringify(server.credentials)).not.toContain("mcp-secret");
    expect(stub.requestHeaders[0]?.get("authorization")).toBe(
      "Bearer mcp-secret"
    );
    await expect(toolsOf(business.id)).resolves.toMatchObject([
      { name: "track_order", source: "mcp", riskLevel: null },
      {
        name: "update_address",
        source: "mcp",
        riskLevel: null,
        inputSchema: null,
      },
    ]);
  });

  it("doesn't offer an MCP tool to the AI until it has a risk level", async () => {
    await using stub = await startStubMcpServer([trackOrder]);
    const { business, conversation } = await seedConversation();
    await add(business.id, serverAt(stub.url));

    const model = modelCallingToolThen("track_order", ORDER_INPUT, REPLY);

    await runConversation(
      { db, model, outboxRelay, tools, settings },
      conversation.id,
      signal()
    );

    expect(businessToolsOffered(model)).toStrictEqual([]);
    expect(stub.calls).toStrictEqual([]);
  });

  it("calls an MCP tool with its credentials once it has a risk level", async () => {
    await using stub = await startStubMcpServer([trackOrder]);
    const { business, conversation } = await seedConversation();
    await add(business.id, serverAt(stub.url));

    const configured = await configureMcpTool(
      db,
      business.id,
      await toolIdOf(business.id, "track_order"),
      { riskLevel: "read", requiresVerifiedIdentity: false }
    );

    configured.unwrap();

    const model = modelCallingToolThen("track_order", ORDER_INPUT, REPLY);

    await expect(
      runConversation(
        { db, model, outboxRelay, tools, settings },
        conversation.id,
        signal()
      )
    ).resolves.toBe("replied");

    const [call] = stub.calls;

    expect({
      arguments: call?.arguments,
      authorization: call?.headers.get("authorization"),
    }).toStrictEqual({
      arguments: ORDER_INPUT,
      authorization: "Bearer mcp-secret",
    });
    await expect(
      db
        .select({
          toolName: toolCallsTable.toolName,
          outcome: toolCallsTable.outcome,
          httpStatus: toolCallsTable.httpStatus,
          result: toolCallsTable.result,
        })
        .from(toolCallsTable)
        .where(eq(toolCallsTable.businessId, business.id))
    ).resolves.toStrictEqual([
      {
        toolName: "track_order",
        outcome: "succeeded",
        httpStatus: null,
        result: "RR-20431: shipped with JNE",
      },
    ]);
    expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(
      "shipped with JNE"
    );
  });

  it("records an MCP tool error as a failed call", async () => {
    await using stub = await startStubMcpServer([
      { ...trackOrder, reply: { text: "Order not found", isError: true } },
    ]);

    const { business, conversation } = await seedConversation();
    await add(business.id, serverAt(stub.url));
    await allowRead(business.id, "track_order");

    await runConversation(
      {
        db,
        model: modelCallingToolThen("track_order", ORDER_INPUT, REPLY),
        outboxRelay,
        tools,
        settings,
      },
      conversation.id,
      signal()
    );

    await expect(
      db
        .select({
          outcome: toolCallsTable.outcome,
          result: toolCallsTable.result,
        })
        .from(toolCallsTable)
        .where(eq(toolCallsTable.businessId, business.id))
    ).resolves.toStrictEqual([
      { outcome: "failed", result: "Order not found" },
    ]);
  });

  it("refuses a risk level for a tool whose input Tuntas can't check", async () => {
    await using stub = await startStubMcpServer([updateAddress]);
    const { business } = await seedConversation();
    await add(business.id, serverAt(stub.url));

    const configured = await configureMcpTool(
      db,
      business.id,
      await toolIdOf(business.id, "update_address"),
      { riskLevel: "safe_write", requiresVerifiedIdentity: false }
    );

    expect(configured.isErr() && configured.error._tag).toBe(
      "McpToolInputUnsupported"
    );
  });

  it("skips an MCP tool whose name the Business already uses", async () => {
    await using stub = await startStubMcpServer([trackOrder]);
    const { business } = await seedConversation();

    const registered = await registerTool(db, tools, business.id, {
      name: "track_order",
      description: "The HTTP one",
      inputSchema: { type: "object", properties: {}, required: [] },
      endpoint: "http://127.0.0.1:9/orders",
      riskLevel: "read",
      requiresVerifiedIdentity: false,
      secretHeaders: [],
    });

    registered.unwrap();

    const { sync } = await add(business.id, serverAt(stub.url));

    expect(sync.skipped).toStrictEqual([
      { name: "track_order", reason: "name_taken" },
    ]);
    await expect(toolsOf(business.id)).resolves.toMatchObject([
      { name: "track_order", source: "http" },
    ]);
  });

  it("refreshes the tools and keeps the risk levels already set", async () => {
    await using stub = await startStubMcpServer([trackOrder, updateAddress]);
    const { business } = await seedConversation();
    const { server } = await add(business.id, serverAt(stub.url));
    await allowRead(business.id, "track_order");

    stub.replaceTools([
      { ...trackOrder, description: "Tracks an order" },
      {
        name: "cancel_order",
        description: "Cancels an order",
        inputSchema: z.object({ orderNumber: z.string() }),
        reply: { text: "Cancelled" },
      },
    ]);

    const synced = await syncMcpServer(
      db,
      tools,
      business.id,
      server.id,
      signal()
    );

    expect(synced.unwrap()).toStrictEqual({
      added: ["cancel_order"],
      updated: ["track_order"],
      removed: ["update_address"],
      skipped: [],
      unsupported: [],
    });
    await expect(toolsOf(business.id)).resolves.toMatchObject([
      { name: "cancel_order", riskLevel: null },
      { name: "track_order", riskLevel: "read" },
    ]);
  });

  it("refuses an MCP server it can't reach and stores nothing", async () => {
    const { business } = await seedConversation();

    const added = await addMcpServer(
      db,
      tools,
      business.id,
      serverAt("http://127.0.0.1:9/mcp"),
      signal()
    );

    expect(added.isErr() && added.error._tag).toBe("McpServerUnreachable");
    await expect(
      db
        .select()
        .from(mcpServersTable)
        .where(eq(mcpServersTable.businessId, business.id))
    ).resolves.toStrictEqual([]);
  });

  it("removes an MCP server together with its tools", async () => {
    await using stub = await startStubMcpServer([trackOrder]);
    const { business } = await seedConversation();
    const { server } = await add(business.id, serverAt(stub.url));

    const removed = await removeMcpServer(db, business.id, server.id);

    expect(removed.unwrap()).toBe(server.id);
    await expect(toolsOf(business.id)).resolves.toStrictEqual([]);
  });

  it("shows an MCP server and its tools in the console without secret values", async () => {
    await using stub = await startStubMcpServer([trackOrder, updateAddress]);
    const { business } = await seedConversation();
    const client = await consoleClientFor(business.id);

    const { server } = await client.console.mcpServers.add(serverAt(stub.url));

    const trackOrderId = server.tools.find(
      ({ name }) => name === "track_order"
    )?.toolId;

    if (trackOrderId === undefined) {
      throw new Error("track_order wasn't listed");
    }

    await client.console.mcpServers.configureTool({
      toolId: trackOrderId,
      riskLevel: "read",
    });

    const listed = await client.console.mcpServers.list();

    expect(JSON.stringify(listed)).not.toContain("mcp-secret");
    expect(listed).toMatchObject([
      {
        name: "Order system",
        url: stub.url,
        credentialHeaderNames: ["Authorization"],
        tools: [
          {
            name: "track_order",
            riskLevel: "read",
            offeredTo: "every_customer",
          },
          {
            name: "update_address",
            riskLevel: null,
            inputSchema: null,
            offeredTo: null,
          },
        ],
      },
    ]);
  });

  it("makes an approved MCP call with the Approval as its idempotency key", async () => {
    await using stub = await startStubMcpServer([trackOrder]);
    const { business } = await seedConversation();
    await add(business.id, serverAt(stub.url));
    const toolId = await toolIdOf(business.id, "track_order");

    const configured = await configureMcpTool(db, business.id, toolId, {
      riskLevel: "needs_approval",
      requiresVerifiedIdentity: false,
    });

    configured.unwrap();

    const { response } = await callApprovedTool(
      tools,
      await findRunnableTool(db, toolId),
      { approvalId: "apv_123", input: ORDER_INPUT, customerRef: null },
      signal()
    );

    expect(response).toStrictEqual({
      outcome: "succeeded",
      httpStatus: null,
      result: "RR-20431: shipped with JNE",
    });
    expect(stub.calls[0]?.headers.get("idempotency-key")).toBe("apv_123");
  });
});
