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
import { Pool } from "pg";

import { createApp } from "../src/app.ts";
import { createOutboxRelay } from "../src/modules/outbox/relay.ts";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://tuntas@localhost:5432/tuntas_test";

export const createHarness = () => {
  const pool = new Pool({ connectionString: TEST_DATABASE_URL, max: 4 });
  const db = createDB(pool);
  const shutdown = new AbortController();
  const outboxRelay = createOutboxRelay(shutdown.signal);
  const agentRunWakes = { count: 0 };

  const app = createApp({
    db,
    outboxRelay,
    wakeAgentRuns: () => {
      agentRunWakes.count += 1;
    },
  });

  const clientFor = (key?: string): ServerClient =>
    createORPCClient(
      new RPCLink({
        url: "http://localhost/rpc",
        headers: key === undefined ? {} : { authorization: `Bearer ${key}` },
        fetch: async (request) => await app.fetch(request),
      })
    );

  const close = async () => {
    shutdown.abort();
    await pool.end();
  };

  return { app, db, outboxRelay, agentRunWakes, clientFor, close };
};

type DB = ReturnType<typeof createDB>;

export const createTicket = async (db: DB, businessId: string) => {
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
      number: 1001,
      handoffSummary: {
        customerWants: "A refund",
        aiChecked: [],
        escalationReason: "Refunds need a person",
        suggestedNextSteps: [],
      },
    })
    .returning();

  return { ticket, conversation, chatId };
};

export const createTicketInThread = async (db: DB, businessId: string) => {
  const threadId = `thread-${crypto.randomUUID()}`;
  const { ticket, conversation, chatId } = await createTicket(db, businessId);
  await db.insert(channelRefsTable).values({
    entityType: "ticket",
    entityId: ticket.id,
    channel: "discord",
    externalId: threadId,
  });

  return { ticket, conversation, threadId, chatId };
};
