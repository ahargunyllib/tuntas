import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import {
  agentRunsTable,
  businessesTable,
  channelConnectionsTable,
  conversationsTable,
  createDB,
  customersTable,
  messagesTable,
  runMigrations,
} from "../src/index.ts";

// The tuntas_test database from compose.yaml (`vp run db:up`), or the CI service.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://tuntas@localhost:5432/tuntas_test";

const pool = new Pool({ connectionString: TEST_DATABASE_URL, max: 2 });
const db = createDB(pool);

const createCustomer = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Toko Contoh" })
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
  return { business, customer };
};

describe("schema", () => {
  beforeAll(async () => {
    await db.execute(sql`drop schema if exists drizzle cascade`);
    await db.execute(sql`drop schema if exists public cascade`);
    await db.execute(sql`create schema public`);
    await runMigrations(db);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("gives IDs a prefix per table and stores columns in snake_case", async () => {
    const { business, customer } = await createCustomer();

    expect(business.id).toMatch(/^biz_[0-9A-Za-z]{21}$/u);
    expect(customer.id).toMatch(/^cus_[0-9A-Za-z]{21}$/u);

    const { rows } = await pool.query(
      "select business_id, external_user_id from customers where id = $1",
      [customer.id]
    );
    expect(rows).toStrictEqual([
      { business_id: business.id, external_user_id: customer.externalUserId },
    ]);
  });

  it("allows one open conversation per customer and channel", async () => {
    const { business, customer } = await createCustomer();
    const conversation = {
      businessId: business.id,
      customerId: customer.id,
      channel: "telegram" as const,
      externalChatId: "chat-1",
    };

    await db.insert(conversationsTable).values(conversation);
    await expect(
      db.insert(conversationsTable).values(conversation)
    ).rejects.toThrow("Failed query");

    await db
      .update(conversationsTable)
      .set({ status: "closed", outcome: "ai_answered", closedAt: new Date() })
      .where(eq(conversationsTable.customerId, customer.id));
    await expect(
      db.insert(conversationsTable).values(conversation)
    ).resolves.toBeDefined();
  });

  it("allows one connection per business and channel", async () => {
    const { business } = await createCustomer();
    const connection = {
      businessId: business.id,
      channel: "telegram" as const,
      keyHash: crypto.randomUUID(),
    };

    const [created] = await db
      .insert(channelConnectionsTable)
      .values(connection)
      .returning();
    expect(created.id).toMatch(/^chn_[0-9A-Za-z]{21}$/u);
    await expect(
      db
        .insert(channelConnectionsTable)
        .values({ ...connection, keyHash: crypto.randomUUID() })
    ).rejects.toThrow("Failed query");
  });

  it("allows one unfinished agent run per conversation", async () => {
    const { business, customer } = await createCustomer();
    const [conversation] = await db
      .insert(conversationsTable)
      .values({
        businessId: business.id,
        customerId: customer.id,
        channel: "telegram",
        externalChatId: "chat-3",
      })
      .returning();
    const run = {
      businessId: business.id,
      conversationId: conversation.id,
      answeredThrough: new Date(),
    };

    const [first] = await db.insert(agentRunsTable).values(run).returning();
    expect(first.id).toMatch(/^run_[0-9A-Za-z]{21}$/u);
    await expect(db.insert(agentRunsTable).values(run)).rejects.toThrow(
      "Failed query"
    );

    await db
      .update(agentRunsTable)
      .set({ status: "succeeded", decision: "reply", costUsd: 0.000018 })
      .where(eq(agentRunsTable.id, first.id));
    await expect(db.insert(agentRunsTable).values(run)).resolves.toBeDefined();

    const [finished] = await db
      .select()
      .from(agentRunsTable)
      .where(eq(agentRunsTable.id, first.id));
    expect(finished.costUsd).toBe(0.000018);
  });

  it("keeps a message that a channel delivers twice only once", async () => {
    const { business, customer } = await createCustomer();
    const [conversation] = await db
      .insert(conversationsTable)
      .values({
        businessId: business.id,
        customerId: customer.id,
        channel: "telegram",
        externalChatId: "chat-2",
      })
      .returning();
    const message = {
      businessId: business.id,
      conversationId: conversation.id,
      author: "customer" as const,
      body: "Where is my order?",
      externalChannel: "telegram" as const,
      externalChatId: "chat-2",
      externalMessageId: "42",
    };

    await db.insert(messagesTable).values(message).onConflictDoNothing();
    await db.insert(messagesTable).values(message).onConflictDoNothing();

    const found = await db.query.conversationsTable.findFirst({
      where: { id: conversation.id },
      with: { customer: true, messages: true },
    });
    expect(found?.customer.displayName).toBe("Rina");
    expect(found?.messages.map((m) => m.body)).toStrictEqual([
      "Where is my order?",
    ]);
  });
});
