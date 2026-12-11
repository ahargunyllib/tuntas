import { ORPCError } from "@orpc/client";
import { traverseContractProcedures } from "@orpc/server";
import {
  contract,
  conversationIdSchema,
  messageIdSchema,
  knowledgeDocumentIdSchema,
  knowledgeGapSuggestionIdSchema,
  knowledgeWarningIdSchema,
  mcpServerIdSchema,
  qaEntryIdSchema,
  toolIdSchema,
} from "@tuntas/contracts";
import type { ServerClient } from "@tuntas/contracts";
import { businessesTable } from "@tuntas/db";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { createHarness, signInEnv, uniqueEmail } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const {
  db,
  app,
  appWithSignIn,
  clientOf,
  clientFor,
  signInAs,
  consoleClientFor,
  close,
} = createHarness();

const CUSTOMER_TEXT = "Thanks for waiting. Someone will reply soon.";

const MISSING_DOCUMENT = knowledgeDocumentIdSchema.parse("kdoc_missing");

const MISSING_QA_ENTRY = qaEntryIdSchema.parse("qa_missing");

const MISSING_WARNING = knowledgeWarningIdSchema.parse("kwarn_missing");

const MISSING_SUGGESTION =
  knowledgeGapSuggestionIdSchema.parse("kgsug_missing");

const consoleCalls = (client: ServerClient) => ({
  "knowledge.list": async () => {
    await client.console.knowledge.list();
  },
  "knowledge.get": async () => {
    await client.console.knowledge.get({
      knowledgeDocumentId: MISSING_DOCUMENT,
    });
  },
  "knowledge.create": async () => {
    await client.console.knowledge.create({
      title: "Returns",
      body: "Returns: 30 days.",
    });
  },
  "knowledge.update": async () => {
    await client.console.knowledge.update({
      knowledgeDocumentId: MISSING_DOCUMENT,
      title: "Returns",
      body: "Returns: 30 days.",
    });
  },
  "knowledge.remove": async () => {
    await client.console.knowledge.remove({
      knowledgeDocumentId: MISSING_DOCUMENT,
    });
  },
  "knowledge.importUrl": async () => {
    await client.console.knowledge.importUrl({
      url: "https://example.com/returns",
    });
  },
  "knowledge.upload": async () => {
    await client.console.knowledge.upload({
      file: new File(["## Returns\n30 days."], "returns.md"),
    });
  },
  "knowledge.dismissWarning": async () => {
    await client.console.knowledge.dismissWarning({
      knowledgeWarningId: MISSING_WARNING,
    });
  },
  "onboarding.get": async () => {
    await client.console.onboarding.get();
  },
  "onboarding.save": async () => {
    await client.console.onboarding.save({ contact: "hello@example.com" });
  },
  "knowledgeGaps.list": async () => {
    await client.console.knowledgeGaps.list();
  },
  "knowledgeGaps.find": async () => {
    await client.console.knowledgeGaps.find();
  },
  "knowledgeGaps.dismiss": async () => {
    await client.console.knowledgeGaps.dismiss({
      knowledgeGapSuggestionId: MISSING_SUGGESTION,
    });
  },
  "qaEntries.create": async () => {
    await client.console.qaEntries.create({
      question: "Do you ship abroad?",
      answer: "No.",
    });
  },
  "qaEntries.update": async () => {
    await client.console.qaEntries.update({
      qaEntryId: MISSING_QA_ENTRY,
      question: "Do you ship abroad?",
      answer: "No.",
    });
  },
  "qaEntries.remove": async () => {
    await client.console.qaEntries.remove({ qaEntryId: MISSING_QA_ENTRY });
  },
  "customerTexts.get": async () => {
    await client.console.customerTexts.get();
  },
  "customerTexts.replace": async () => {
    await client.console.customerTexts.replace({
      delayNotice: CUSTOMER_TEXT,
      aiUnavailableHandover: CUSTOMER_TEXT,
    });
  },
  "conversations.list": async () => {
    await client.console.conversations.list({});
  },
  "conversations.get": async () => {
    await client.console.conversations.get({
      conversationId: conversationIdSchema.parse("cnv_missing"),
    });
  },
  "conversations.rateReply": async () => {
    await client.console.conversations.rateReply({
      messageId: messageIdSchema.parse("msg_missing"),
      rating: "good",
    });
  },
  "tools.list": async () => {
    await client.console.tools.list();
  },
  "tools.create": async () => {
    await client.console.tools.create({
      name: "get_order_status",
      description: "Looks up an order",
      inputSchema: { type: "object", properties: {}, required: [] },
      endpoint: "https://tools.example.com/orders",
      riskLevel: "read",
    });
  },
  "tools.update": async () => {
    await client.console.tools.update({
      toolId: toolIdSchema.parse("tool_missing"),
      name: "get_order_status",
      description: "Looks up an order",
      inputSchema: { type: "object", properties: {}, required: [] },
      endpoint: "https://tools.example.com/orders",
      riskLevel: "read",
      secretHeaders: { action: "keep" },
    });
  },
  "tools.delete": async () => {
    await client.console.tools.delete({
      toolId: toolIdSchema.parse("tool_missing"),
    });
  },
  "mcpServers.list": async () => {
    await client.console.mcpServers.list();
  },
  "mcpServers.add": async () => {
    await client.console.mcpServers.add({
      name: "Order system",
      url: "https://tools.example.com/mcp",
    });
  },
  "mcpServers.refresh": async () => {
    await client.console.mcpServers.refresh({
      mcpServerId: mcpServerIdSchema.parse("mcp_missing"),
    });
  },
  "mcpServers.configureTool": async () => {
    await client.console.mcpServers.configureTool({
      toolId: toolIdSchema.parse("tool_missing"),
      riskLevel: "read",
    });
  },
  "mcpServers.remove": async () => {
    await client.console.mcpServers.remove({
      mcpServerId: mcpServerIdSchema.parse("mcp_missing"),
    });
  },
  "identityEndpoint.get": async () => {
    await client.console.identityEndpoint.get();
  },
  "identityEndpoint.replace": async () => {
    await client.console.identityEndpoint.replace({
      endpoint: "https://tools.example.com/identity",
    });
  },
  "identityEndpoint.remove": async () => {
    await client.console.identityEndpoint.remove();
  },
  "metrics.get": async () => {
    await client.console.metrics.get({ days: 7 });
  },
  "tickets.queue": async () => {
    await client.console.tickets.queue();
  },
  "tickets.get": async () => {
    await client.console.tickets.get({ ticketNumber: "TCK-1" });
  },
});

const orpcErrorSchema = z.instanceof(ORPCError);

const outcomeOf = async (call: () => Promise<void>) => {
  try {
    await call();

    return "served";
  } catch (error) {
    return orpcErrorSchema.parse(error).code;
  }
};

const consoleOutcomes = async (client: ServerClient) =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(consoleCalls(client)).map(
        async ([path, call]) => [path, await outcomeOf(call)] as const
      )
    )
  );

const consoleProcedurePaths = () => {
  const paths: string[] = [];

  traverseContractProcedures(
    { router: contract.console, path: [] },
    ({ path }) => {
      paths.push(path.join("."));
    }
  );

  return paths;
};

const everyCallUnauthorized = Object.fromEntries(
  consoleProcedurePaths().map((path) => [path, "UNAUTHORIZED"] as const)
);

describe("console access", () => {
  afterAll(async () => {
    await close();
  });

  it("checks every console procedure", () => {
    expect(
      Object.keys(consoleCalls(clientOf(app, {}))).toSorted()
    ).toStrictEqual(consoleProcedurePaths().toSorted());
  });

  it("refuses every console procedure while sign-in is unavailable", async () => {
    await expect(consoleOutcomes(clientOf(app, {}))).resolves.toStrictEqual(
      everyCallUnauthorized
    );
  });

  it("keeps the health check and the channel procedures working without sign-in settings", async () => {
    const health = await app.request("/health");

    expect(health.status).toBe(200);
    await expect(
      clientOf(app, {}).system.ping({ from: "test" })
    ).resolves.toMatchObject({ ok: true });

    const { telegram } = await createBusinessWithConnections(db, "Toko Contoh");
    const chatId = crypto.randomUUID();

    await expect(
      clientFor(telegram.key).customerChannel.receiveMessage({
        chat: { externalId: chatId },
        sender: { externalId: `user-${chatId}`, displayName: "Rina" },
        message: {
          externalId: "1",
          text: "Is my order on its way?",
          sentAt: new Date().toISOString(),
        },
      })
    ).resolves.toStrictEqual({ status: "accepted" });
  });

  it("refuses every console procedure without a session", async () => {
    await expect(
      consoleOutcomes(clientOf(appWithSignIn(signInEnv([uniqueEmail()])), {}))
    ).resolves.toStrictEqual(everyCallUnauthorized);
  });

  it("refuses every console procedure for an email taken off the allowlist", async () => {
    const email = uniqueEmail();
    const headers = await signInAs(signInEnv([email]), email);

    await expect(
      consoleOutcomes(
        clientOf(appWithSignIn(signInEnv([uniqueEmail()])), headers)
      )
    ).resolves.toStrictEqual(everyCallUnauthorized);
  });

  it("serves the console to a Business admin on the allowlist", async () => {
    const [business] = await db
      .insert(businessesTable)
      .values({ name: "Toko Contoh" })
      .returning();

    const client = await consoleClientFor(business.id);

    await expect(client.console.tickets.queue()).resolves.toStrictEqual({
      tickets: [],
      unclaimedMinutes: 30,
    });
  });
});
