import { businessesTable, parseId, toolsTable } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { saveIdentityEndpoint } from "../src/modules/identity/service.ts";
import { createToolHttpClient } from "../src/modules/tools/http.ts";
import { registerTool } from "../src/modules/tools/service.ts";
import type { NewTool } from "../src/modules/tools/service.ts";
import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, tools, consoleClientFor, close } = createHarness();

const ORDER_TOOL = {
  name: "get_order_status",
  description: "Looks up an order's shipping status",
  inputSchema: {
    type: "object",
    properties: { orderNumber: { type: "string" } },
    required: ["orderNumber"],
  },
  endpoint: "https://api.example.com/orders",
  riskLevel: "read",
  requiresVerifiedIdentity: false,
  secretHeaders: [{ name: "Authorization", value: "Bearer secret-123" }],
} satisfies NewTool;

const createBusiness = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Rumah Rapi" })
    .returning();

  return { business, client: await consoleClientFor(business.id) };
};

const storedTool = async (toolId: string) => {
  const [tool] = await db
    .select()
    .from(toolsTable)
    .where(eq(toolsTable.id, parseId("tool", toolId)));

  return tool;
};

describe("the console's tools", () => {
  afterAll(async () => {
    await close();
  });

  it("registers a tool and lists it without its secret values", async () => {
    const { business, client } = await createBusiness();

    const created = await client.console.tools.create(ORDER_TOOL);

    expect(created).toMatchObject({
      name: "get_order_status",
      riskLevel: "read",
      credentialHeaderNames: ["Authorization"],
      offeredTo: "every_customer",
    });

    const listed = await client.console.tools.list();

    expect(listed).toStrictEqual([created]);
    expect(JSON.stringify(listed)).not.toContain("secret-123");

    const [stored] = await db
      .select()
      .from(toolsTable)
      .where(eq(toolsTable.businessId, business.id));

    expect(JSON.stringify(stored)).not.toContain("secret-123");
    expect(stored?.credentials?.ciphertext).toBeTruthy();
  });

  it("offers a tool that needs approval like any other tool", async () => {
    const { client } = await createBusiness();

    await expect(
      client.console.tools.create({
        ...ORDER_TOOL,
        name: "refund_order",
        riskLevel: "needs_approval",
      })
    ).resolves.toMatchObject({ offeredTo: "every_customer" });
  });

  it("refuses a second tool with the same name in one Business", async () => {
    const { client } = await createBusiness();
    const other = await createBusiness();

    await client.console.tools.create(ORDER_TOOL);

    await expect(client.console.tools.create(ORDER_TOOL)).rejects.toMatchObject(
      { code: "TOOL_NAME_TAKEN" }
    );
    await expect(
      other.client.console.tools.create(ORDER_TOOL)
    ).resolves.toMatchObject({ name: ORDER_TOOL.name });
  });

  it("refuses a header Tuntas sets itself", async () => {
    const { client } = await createBusiness();

    await expect(
      client.console.tools.create({
        ...ORDER_TOOL,
        secretHeaders: [{ name: "Idempotency-Key", value: "x" }],
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("deletes a tool only in its own Business", async () => {
    const { client } = await createBusiness();
    const other = await createBusiness();

    const { toolId } = await client.console.tools.create(ORDER_TOOL);

    await expect(
      other.client.console.tools.delete({ toolId })
    ).rejects.toMatchObject({ code: "TOOL_NOT_FOUND" });

    await client.console.tools.delete({ toolId });

    await expect(client.console.tools.list()).resolves.toStrictEqual([]);
    await expect(client.console.tools.delete({ toolId })).rejects.toMatchObject(
      { code: "TOOL_NOT_FOUND" }
    );
  });

  it("edits a tool and keeps its secret headers", async () => {
    const { client } = await createBusiness();

    const { toolId } = await client.console.tools.create(ORDER_TOOL);
    const before = await storedTool(toolId);

    const edited = await client.console.tools.update({
      ...ORDER_TOOL,
      toolId,
      description: "Looks up where an order is and when it arrives",
      endpoint: "https://api.example.com/v2/orders",
      riskLevel: "safe_write",
      secretHeaders: { action: "keep" },
    });

    expect(edited).toMatchObject({
      toolId,
      description: "Looks up where an order is and when it arrives",
      endpoint: "https://api.example.com/v2/orders",
      riskLevel: "safe_write",
      credentialHeaderNames: ["Authorization"],
    });
    await expect(client.console.tools.list()).resolves.toStrictEqual([edited]);

    const after = await storedTool(toolId);

    expect(after?.credentials).toStrictEqual(before?.credentials);
  });

  it("replaces a tool's secret headers", async () => {
    const { client } = await createBusiness();

    const { toolId } = await client.console.tools.create(ORDER_TOOL);
    const before = await storedTool(toolId);

    const replaced = await client.console.tools.update({
      ...ORDER_TOOL,
      toolId,
      secretHeaders: {
        action: "replace",
        secretHeaders: [{ name: "X-Api-Key", value: "new-secret-456" }],
      },
    });

    expect(replaced.credentialHeaderNames).toStrictEqual(["X-Api-Key"]);

    const after = await storedTool(toolId);

    expect(after?.credentials?.ciphertext).toBeTruthy();
    expect(after?.credentials).not.toStrictEqual(before?.credentials);
    expect(JSON.stringify(after)).not.toContain("new-secret-456");
  });

  it("removes a tool's secret headers", async () => {
    const { client } = await createBusiness();

    const { toolId } = await client.console.tools.create(ORDER_TOOL);

    const removed = await client.console.tools.update({
      ...ORDER_TOOL,
      toolId,
      secretHeaders: { action: "replace", secretHeaders: [] },
    });

    expect(removed.credentialHeaderNames).toStrictEqual([]);
    await expect(storedTool(toolId)).resolves.toMatchObject({
      credentials: null,
    });
  });

  it("refuses to rename a tool to another tool's name", async () => {
    const { client } = await createBusiness();

    await client.console.tools.create(ORDER_TOOL);

    const { toolId } = await client.console.tools.create({
      ...ORDER_TOOL,
      name: "refund_order",
    });

    await expect(
      client.console.tools.update({
        ...ORDER_TOOL,
        toolId,
        secretHeaders: { action: "keep" },
      })
    ).rejects.toMatchObject({ code: "TOOL_NAME_TAKEN" });
  });

  it("edits a tool only in its own Business", async () => {
    const { client } = await createBusiness();
    const other = await createBusiness();

    const { toolId } = await client.console.tools.create(ORDER_TOOL);

    await expect(
      other.client.console.tools.update({
        ...ORDER_TOOL,
        toolId,
        description: "Taken over",
        secretHeaders: { action: "keep" },
      })
    ).rejects.toMatchObject({ code: "TOOL_NOT_FOUND" });
    await expect(client.console.tools.list()).resolves.toMatchObject([
      { description: ORDER_TOOL.description },
    ]);
  });

  it.each([
    "http://api.example.com/orders",
    "https://127.0.0.1/orders",
    "https://localhost/orders",
  ])(
    "refuses the non-public endpoint %s when private endpoints are not allowed",
    async (endpoint) => {
      const { business } = await createBusiness();
      await using http = createToolHttpClient(false);

      const registered = await registerTool(
        db,
        { credentials: null, http },
        business.id,
        { ...ORDER_TOOL, endpoint, secretHeaders: [] }
      );

      expect(registered.isErr() && registered.error._tag).toBe(
        "ToolEndpointNotAllowed"
      );
    }
  );

  it("refuses credentials when no credentials key is set", async () => {
    const { business } = await createBusiness();
    const access = { ...tools, credentials: null };

    const refused = await registerTool(db, access, business.id, ORDER_TOOL);

    expect(refused.isErr() && refused.error._tag).toBe(
      "ToolCredentialsUnavailable"
    );

    const withoutSecrets = await registerTool(db, access, business.id, {
      ...ORDER_TOOL,
      secretHeaders: [],
    });

    expect(withoutSecrets.isOk()).toBeTruthy();
  });

  it("sets, reads, and removes the identity endpoint without its secret values", async () => {
    const { business, client } = await createBusiness();

    await expect(client.console.identityEndpoint.get()).resolves.toBeNull();

    const saved = await client.console.identityEndpoint.replace({
      endpoint: "https://api.example.com/tuntas/identity",
      secretHeaders: [{ name: "Authorization", value: "Bearer identity-456" }],
    });

    expect(saved).toStrictEqual({
      endpoint: "https://api.example.com/tuntas/identity",
      credentialHeaderNames: ["Authorization"],
    });
    await expect(client.console.identityEndpoint.get()).resolves.toStrictEqual(
      saved
    );

    const stored = await db.query.businessesTable.findFirst({
      where: { id: business.id },
    });

    expect(JSON.stringify(stored)).not.toContain("identity-456");

    await client.console.identityEndpoint.remove();

    await expect(client.console.identityEndpoint.get()).resolves.toBeNull();
  });

  it("refuses an identity endpoint that isn't public when private endpoints are not allowed", async () => {
    const { business } = await createBusiness();
    await using http = createToolHttpClient(false);

    const saved = await saveIdentityEndpoint(
      db,
      { credentials: null, http },
      business.id,
      { endpoint: "http://api.example.com/tuntas/identity", secretHeaders: [] }
    );

    expect(saved.isErr() && saved.error._tag).toBe("ToolEndpointNotAllowed");
  });
});
