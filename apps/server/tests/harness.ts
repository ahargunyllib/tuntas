import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";
import {
  channelRefsTable,
  conversationsTable,
  createDB,
  customersTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId } from "@tuntas/db";
import { testDatabaseUrl } from "@tuntas/db/testing";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { Pool } from "pg";

import { createApp } from "../src/app.ts";
import type { AgentModel } from "../src/modules/agent-runs/model.ts";
import { findSeededBusiness } from "../src/modules/console/business.ts";
import { createOutboxRelay } from "../src/modules/outbox/relay.ts";
import {
  betterAuthOptions,
  consoleSignInFrom,
} from "../src/modules/sign-in/auth.ts";
import { resolveSignInSettings } from "../src/modules/sign-in/settings.ts";
import type { SignInEnv } from "../src/modules/sign-in/settings.ts";
import { testToolAccess } from "./tool-access.ts";

export const signInEnv = (allowedEmails: string[]): SignInEnv => ({
  BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
  BETTER_AUTH_URL: "http://localhost",
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-client-secret",
  CONSOLE_ALLOWED_EMAILS: allowedEmails.join(","),
});

export const uniqueEmail = () => `admin-${crypto.randomUUID()}@example.com`;

export const createHarness = () => {
  const pool = new Pool({ connectionString: testDatabaseUrl(), max: 4 });
  const db = createDB(pool);
  const shutdown = new AbortController();
  const outboxRelay = createOutboxRelay(shutdown.signal);
  const agentRunWakes = { count: 0 };
  const tools = testToolAccess();

  const dependencies = {
    db,
    outboxRelay,
    wakeAgentRuns: () => {
      agentRunWakes.count += 1;
    },
    findConsoleBusiness: findSeededBusiness,
    consoleSignIn: consoleSignInFrom(db, {}),
    tools,
    model: null,
  };

  const app = createApp(dependencies);

  const clientOf = (
    target: typeof app,
    headers: Record<string, string>
  ): ServerClient =>
    createORPCClient(
      new RPCLink({
        url: "http://localhost/rpc",
        headers,
        fetch: async (request) => await target.fetch(request),
      })
    );

  const clientFor = (key?: string) =>
    clientOf(app, key === undefined ? {} : { authorization: `Bearer ${key}` });

  const appWithSignIn = (env: SignInEnv) =>
    createApp({
      ...dependencies,
      consoleSignIn: consoleSignInFrom(db, env),
    });

  const signInAs = async (env: SignInEnv, email: string) => {
    const resolved = resolveSignInSettings(env);

    if (resolved.status === "unavailable") {
      throw new Error("The test sign-in settings are incomplete");
    }

    const testAuth = betterAuth({
      ...betterAuthOptions(db, resolved.settings),
      plugins: [testUtils()],
    });

    const { test } = await testAuth.$context;

    const user = await test.saveUser(
      test.createUser({ email, name: "Sari", image: null })
    );

    const { headers } = await test.login({ userId: user.id });

    return Object.fromEntries(headers);
  };

  const consoleClientFor = async (
    businessId: BusinessId,
    model: AgentModel | null = null
  ) => {
    const email = uniqueEmail();
    const env = signInEnv([email]);

    return clientOf(
      createApp({
        ...dependencies,
        model,
        consoleSignIn: consoleSignInFrom(db, env),
        findConsoleBusiness: async () =>
          await db.query.businessesTable.findFirst({
            where: { id: businessId },
          }),
      }),
      await signInAs(env, email)
    );
  };

  const close = async () => {
    shutdown.abort();
    await pool.end();
    await tools.http[Symbol.asyncDispose]();
  };

  return {
    app,
    db,
    outboxRelay,
    tools,
    agentRunWakes,
    clientFor,
    consoleClientFor,
    appWithSignIn,
    signInAs,
    clientOf,
    close,
  };
};

type DB = ReturnType<typeof createDB>;

export const createTicket = async (
  db: DB,
  businessId: BusinessId,
  number = 1001
) => {
  const chatId = `chat-${crypto.randomUUID()}`;

  const [customer] = await db
    .insert(customersTable)
    .values({
      businessId,
      channel: "telegram",
      externalUserId: crypto.randomUUID(),
      displayName: "Rina",
    })
    .returning();

  const [conversation] = await db
    .insert(conversationsTable)
    .values({
      businessId,
      customerId: customer.id,
      channel: "telegram",
      externalChatId: chatId,
    })
    .returning();

  const [ticket] = await db
    .insert(ticketsTable)
    .values({
      businessId,
      conversationId: conversation.id,
      number,
      handoffSummary: {
        customerWants: "A refund",
        aiChecked: [],
        escalationReason: "Refunds need a person",
        suggestedNextSteps: [],
        urgencyReason: "",
        toolCalls: [],
      },
    })
    .returning();

  return { ticket, conversation, chatId };
};

export const createTicketInThread = async (
  db: DB,
  businessId: BusinessId,
  number = 1001
) => {
  const threadId = `thread-${crypto.randomUUID()}`;

  const { ticket, conversation, chatId } = await createTicket(
    db,
    businessId,
    number
  );

  await db.insert(channelRefsTable).values({
    entityType: "ticket",
    entityId: ticket.id,
    channel: "discord",
    externalId: threadId,
  });

  return { ticket, conversation, threadId, chatId };
};
