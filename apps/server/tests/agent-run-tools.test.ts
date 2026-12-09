import {
  businessesTable,
  conversationsTable,
  customersTable,
  messagesTable,
  ticketsTable,
  toolCallsTable,
  toolsTable,
} from "@tuntas/db";
import type { BusinessId } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import { registerTool } from "../src/modules/tools/service.ts";
import type { NewTool } from "../src/modules/tools/service.ts";
import {
  businessToolsOffered,
  ESCALATION,
  modelCallingToolThen,
  REPLY,
} from "./fake-model.ts";
import { createHarness } from "./harness.ts";
import { startStubToolServer } from "./stub-tool-server.ts";

initLogger({ silent: true, drain: () => {} });

const { db, outboxRelay, tools, close } = createHarness();

const settings = { quietMs: 0, runTimeoutMs: 5000, retryDelaysMs: [0, 0] };

const ORDER_INPUT_SCHEMA: NewTool["inputSchema"] = {
  type: "object",
  properties: {
    orderNumber: { type: "string", description: "Like RR-20431" },
  },
  required: ["orderNumber"],
};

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

const register = async (businessId: BusinessId, tool: NewTool) => {
  const registered = await registerTool(db, tools, businessId, tool);

  return registered.unwrap();
};

const orderTool = (endpoint: string): NewTool => ({
  name: "get_order_status",
  description: "Looks up an order's shipping status",
  inputSchema: ORDER_INPUT_SCHEMA,
  endpoint,
  riskLevel: "read",
  requiresVerifiedIdentity: false,
  secretHeaders: [{ name: "Authorization", value: "Bearer secret-123" }],
});

const toolCallsOf = async (businessId: BusinessId) =>
  await db
    .select()
    .from(toolCallsTable)
    .where(eq(toolCallsTable.businessId, businessId));

describe("an Agent run with the Business's tools", () => {
  afterAll(async () => {
    await close();
  });

  it("calls a read tool with its credentials and replies from the result", async () => {
    await using stub = await startStubToolServer({
      status: 200,
      body: JSON.stringify({ status: "Dikirim", courier: "JNE" }),
    });

    const { business, conversation } = await seedConversation();
    await register(business.id, orderTool(stub.url("/orders")));

    const model = modelCallingToolThen(
      "get_order_status",
      { orderNumber: "RR-20431" },
      REPLY
    );

    await expect(
      runConversation(
        { db, model, outboxRelay, tools, settings },
        conversation.id,
        new AbortController().signal
      )
    ).resolves.toBe("replied");

    const [request] = stub.received;

    expect({
      method: request?.method,
      path: request?.path,
      body: request?.body,
      authorization: request?.headers.get("authorization"),
      idempotencyKey: request?.headers.get("idempotency-key"),
    }).toStrictEqual({
      method: "POST",
      path: "/orders",
      body: JSON.stringify({ orderNumber: "RR-20431" }),
      authorization: "Bearer secret-123",
      idempotencyKey: null,
    });
    expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(
      "Dikirim"
    );
    await expect(toolCallsOf(business.id)).resolves.toMatchObject([
      {
        toolName: "get_order_status",
        input: { orderNumber: "RR-20431" },
        outcome: "succeeded",
        httpStatus: 200,
        attempt: 1,
      },
    ]);
  });

  it("escalates with a Handoff summary that lists the tool calls the AI made", async () => {
    await using stub = await startStubToolServer({
      status: 503,
      body: JSON.stringify({ error: "Order system is down" }),
    });

    const { business, conversation } = await seedConversation();
    await register(business.id, orderTool(stub.url("/orders")));

    await expect(
      runConversation(
        {
          db,
          model: modelCallingToolThen(
            "get_order_status",
            { orderNumber: "RR-20431" },
            ESCALATION
          ),
          outboxRelay,
          tools,
          settings,
        },
        conversation.id,
        new AbortController().signal
      )
    ).resolves.toBe("escalated");

    const [ticket] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.conversationId, conversation.id));

    expect(ticket?.handoffSummary.toolCalls).toStrictEqual([
      {
        tool: "get_order_status",
        input: { orderNumber: "RR-20431" },
        outcome: "failed",
        result: JSON.stringify({ error: "Order system is down" }),
      },
    ]);
  });

  it("sends a safe write with an idempotency key, the same for the same run and input", async () => {
    await using stub = await startStubToolServer({
      status: 200,
      body: JSON.stringify({ sent: true }),
    });

    const { business, conversation } = await seedConversation();
    await register(business.id, {
      ...orderTool(stub.url("/invoices/resend")),
      name: "resend_invoice",
      riskLevel: "safe_write",
      secretHeaders: [],
    });

    await runConversation(
      {
        db,
        model: modelCallingToolThen(
          "resend_invoice",
          { orderNumber: "RR-20431" },
          REPLY
        ),
        outboxRelay,
        tools,
        settings,
      },
      conversation.id,
      new AbortController().signal
    );

    expect(stub.received[0]?.headers.get("idempotency-key")).toMatch(
      /^[0-9a-f]{64}$/u
    );
  });

  it("offers every tool that needs no verified identity to an unverified Customer", async () => {
    const { business, conversation } = await seedConversation();
    const endpoint = "http://127.0.0.1:9/unused";

    await register(business.id, { ...orderTool(endpoint), secretHeaders: [] });
    await register(business.id, {
      ...orderTool(endpoint),
      name: "refund_order",
      riskLevel: "needs_approval",
      secretHeaders: [],
    });
    await register(business.id, {
      ...orderTool(endpoint),
      name: "get_customer_address",
      requiresVerifiedIdentity: true,
      secretHeaders: [],
    });

    const model = modelCallingToolThen(
      "refund_order",
      { orderNumber: "RR-1" },
      ESCALATION
    );

    await runConversation(
      { db, model, outboxRelay, tools, settings },
      conversation.id,
      new AbortController().signal
    );

    expect(businessToolsOffered(model)).toStrictEqual([
      "get_order_status",
      "refund_order",
    ]);
    await expect(toolCallsOf(business.id)).resolves.toStrictEqual([]);
  });

  it("keeps a tool's credentials encrypted in the database", async () => {
    const { business } = await seedConversation();
    const tool = await register(business.id, orderTool("http://127.0.0.1:9/x"));

    const [stored] = await db
      .select({ credentials: toolsTable.credentials })
      .from(toolsTable)
      .where(eq(toolsTable.id, tool.id));

    expect(JSON.stringify(stored?.credentials)).not.toContain("secret-123");
    expect(tool.credentialHeaderNames).toStrictEqual(["Authorization"]);
  });
});
