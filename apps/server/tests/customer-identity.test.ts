import { once } from "node:events";
import { createServer } from "node:http";

import { getRequestListener } from "@hono/node-server";
import {
  conversationsTable,
  customersTable,
  eventsTable,
  messagesTable,
} from "@tuntas/db";
import type { BusinessId } from "@tuntas/db";
import { SIMULATED_BUSINESSES } from "@tuntas/simulation";
import { createMockApiApp } from "@tuntas/simulation/mock-api";
import { and, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { saveIdentityEndpoint } from "../src/modules/identity/service.ts";
import { registerTool } from "../src/modules/tools/service.ts";
import {
  businessToolsOffered,
  modelCallingToolThen,
  REPLY,
} from "./fake-model.ts";
import { createHarness } from "./harness.ts";
import { startStubToolServer } from "./stub-tool-server.ts";

initLogger({ silent: true, drain: () => {} });

const { db, outboxRelay, tools, clientFor, close } = createHarness();

const [{ mockApi: rumahRapiMockApi }] = SIMULATED_BUSINESSES;

const settings = { quietMs: 0, runTimeoutMs: 5000, retryDelaysMs: [0, 0] };

const handleMockApi = getRequestListener(
  createMockApiApp([rumahRapiMockApi]).fetch
);

const mockApiServer = createServer((request, response) => {
  void handleMockApi(request, response);
});

const mockApiUrl = (path: string) => {
  const { port } = z
    .object({ port: z.number() })
    .parse(mockApiServer.address());

  return `http://127.0.0.1:${port}${path}`;
};

const mockApiAuthorization = {
  name: "Authorization",
  value: `Bearer ${rumahRapiMockApi.token}`,
};

const issueLinkToken = async (customerRef: string) => {
  const response = await fetch(mockApiUrl("/rumah-rapi/identity/link-tokens"), {
    method: "POST",
    headers: {
      authorization: mockApiAuthorization.value,
      "content-type": "application/json",
    },
    body: JSON.stringify({ customer_ref: customerRef }),
  });

  return z.object({ token: z.string() }).parse(await response.json()).token;
};

const businessWithIdentityEndpoint = async () => {
  const { business, telegram } = await createBusinessWithConnections(
    db,
    "Rumah Rapi"
  );

  const saved = await saveIdentityEndpoint(db, tools, business.id, {
    endpoint: mockApiUrl("/rumah-rapi/identity/redeem"),
    secretHeaders: [mockApiAuthorization],
  });

  saved.unwrap();

  return { business, client: clientFor(telegram.key) };
};

const linkRequest = (userId: string, token: string) => ({
  chat: { externalId: `chat-${userId}` },
  sender: { externalId: userId, displayName: "Budi" },
  token,
});

const customerOf = async (businessId: BusinessId, userId: string) =>
  await db.query.customersTable.findFirst({
    where: { businessId, externalUserId: userId },
  });

const seedConversation = async (
  businessId: BusinessId,
  verifiedCustomerRef: string | null
) => {
  const [customer] = await db
    .insert(customersTable)
    .values({
      businessId,
      channel: "telegram",
      externalUserId: crypto.randomUUID(),
      displayName: "Budi",
      verifiedCustomerRef,
    })
    .returning();

  const [conversation] = await db
    .insert(conversationsTable)
    .values({
      businessId,
      customerId: customer.id,
      channel: "telegram",
      externalChatId: `chat-${crypto.randomUUID()}`,
    })
    .returning();

  await db.insert(messagesTable).values({
    businessId,
    conversationId: conversation.id,
    author: "customer",
    body: "Pesanan RR-20431 saya sudah sampai mana?",
    createdAt: new Date(Date.now() - 10_000),
  });

  return conversation;
};

const orderTool = (endpoint: string) => ({
  name: "lihat_status_pesanan",
  description: "Melihat status pesanan",
  inputSchema: {
    type: "object" as const,
    properties: { nomor_pesanan: { type: "string" as const } },
    required: ["nomor_pesanan"],
  },
  endpoint,
  riskLevel: "read" as const,
  requiresVerifiedIdentity: true,
  secretHeaders: [],
});

const orderService = async () =>
  await startStubToolServer({
    status: 200,
    body: JSON.stringify({ status: "Dikirim" }),
  });

const runWithOrderTool = async (
  stub: Awaited<ReturnType<typeof orderService>>,
  verifiedCustomerRef: string | null
) => {
  const { business } = await createBusinessWithConnections(db, "Rumah Rapi");

  const registered = await registerTool(
    db,
    tools,
    business.id,
    orderTool(stub.url("/orders"))
  );

  registered.unwrap();

  const conversation = await seedConversation(business.id, verifiedCustomerRef);

  const model = modelCallingToolThen(
    "lihat_status_pesanan",
    { nomor_pesanan: "RR-20431" },
    REPLY
  );

  await runConversation(
    { db, model, outboxRelay, tools, settings },
    conversation.id,
    new AbortController().signal
  );

  return model;
};

describe("Customer identity", () => {
  beforeAll(async () => {
    mockApiServer.listen(0, "127.0.0.1");
    await once(mockApiServer, "listening");
  });

  afterAll(async () => {
    mockApiServer.close();
    await close();
  });

  describe("Customer identity verification", () => {
    it("links a Customer's Channel account to the Business's customer reference", async () => {
      const { business, client } = await businessWithIdentityEndpoint();
      const userId = crypto.randomUUID();
      const token = await issueLinkToken("rr-cust-1001");

      await expect(
        client.customerChannel.linkIdentity(linkRequest(userId, token))
      ).resolves.toMatchObject({ outcome: "linked" });

      const customer = await customerOf(business.id, userId);

      expect(customer?.verifiedCustomerRef).toBe("rr-cust-1001");
      await expect(
        db
          .select({ type: eventsTable.type })
          .from(eventsTable)
          .where(
            and(
              eq(eventsTable.businessId, business.id),
              eq(eventsTable.subjectId, customer?.id ?? "")
            )
          )
      ).resolves.toStrictEqual([{ type: "customer.verified" }]);
    });

    it("accepts a token once: again for the same Customer, never for another", async () => {
      const { business, client } = await businessWithIdentityEndpoint();
      const userId = crypto.randomUUID();
      const otherUserId = crypto.randomUUID();
      const token = await issueLinkToken("rr-cust-1001");

      await client.customerChannel.linkIdentity(linkRequest(userId, token));

      await expect(
        client.customerChannel.linkIdentity(linkRequest(userId, token))
      ).resolves.toMatchObject({ outcome: "linked" });
      await expect(
        client.customerChannel.linkIdentity(linkRequest(otherUserId, token))
      ).resolves.toMatchObject({ outcome: "not_linked" });
      await expect(
        customerOf(business.id, otherUserId)
      ).resolves.toBeUndefined();
    });

    it("refuses a token the Business doesn't know", async () => {
      const { business, client } = await businessWithIdentityEndpoint();
      const userId = crypto.randomUUID();

      await expect(
        client.customerChannel.linkIdentity(
          linkRequest(userId, "made-up-token")
        )
      ).resolves.toMatchObject({ outcome: "not_linked" });
      await expect(customerOf(business.id, userId)).resolves.toBeUndefined();
    });

    it("refuses to link when the Business has no identity endpoint", async () => {
      const { telegram } = await createBusinessWithConnections(
        db,
        "Toko Contoh"
      );

      await expect(
        clientFor(telegram.key).customerChannel.linkIdentity(
          linkRequest(crypto.randomUUID(), "any-token")
        )
      ).resolves.toMatchObject({ outcome: "not_linked" });
    });
  });

  describe("tools that need a verified identity", () => {
    it("never calls one for an unverified Customer, and tells the AI it needs verification", async () => {
      await using stub = await orderService();
      const model = await runWithOrderTool(stub, null);

      expect(stub.received).toStrictEqual([]);
      expect(businessToolsOffered(model)).toStrictEqual([]);
      expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).toContain(
        "lihat_status_pesanan: Melihat status pesanan"
      );
    });

    it("calls one with the verified reference in a header, not in the input", async () => {
      await using stub = await orderService();
      await runWithOrderTool(stub, "rr-cust-1001");

      expect(
        stub.received.map(({ headers, body }) => ({
          customerRef: headers.get("tuntas-customer-ref"),
          body,
        }))
      ).toStrictEqual([
        {
          customerRef: "rr-cust-1001",
          body: JSON.stringify({ nomor_pesanan: "RR-20431" }),
        },
      ]);
    });
  });
});
