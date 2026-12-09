import {
  customersTable,
  eventsTable,
  messagesTable,
  operatorsTable,
  outboxCommandsTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId, SelectTicket } from "@tuntas/db";
import { and, asc, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { storedOutboxCommandSchema } from "../src/modules/outbox/commands.ts";
import { createHarness, createTicketInThread } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, agentRunWakes, clientFor, close } = createHarness();

const operatorCommandsOf = async (businessId: BusinessId) => {
  const rows = await db
    .select()
    .from(outboxCommandsTable)
    .where(
      and(
        eq(outboxCommandsTable.businessId, businessId),
        eq(outboxCommandsTable.channel, "discord")
      )
    )
    .orderBy(asc(outboxCommandsTable.sequence));

  return rows.map((row) =>
    storedOutboxCommandSchema.parse({ ...row.payload, kind: row.kind })
  );
};

const setUpTicket = async (status: SelectTicket["status"], owned: boolean) => {
  const { business, telegram, discord } = await createBusinessWithConnections(
    db,
    "Toko Contoh"
  );

  const { ticket, conversation, threadId, chatId } = await createTicketInThread(
    db,
    business.id
  );

  const [owner] = await db
    .insert(operatorsTable)
    .values({
      businessId: business.id,
      channel: "discord",
      externalUserId: crypto.randomUUID(),
      displayName: "Ayu",
    })
    .returning();

  await db
    .update(ticketsTable)
    .set({
      status,
      ownerId: owned ? owner.id : null,
      resolvedAt: status === "resolved" ? new Date() : null,
    })
    .where(eq(ticketsTable.id, ticket.id));

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(eq(customersTable.id, conversation.customerId));

  const reply = async (messageId: string, text: string) =>
    await clientFor(telegram.key).customerChannel.receiveMessage({
      chat: { externalId: chatId },
      sender: { externalId: customer.externalUserId, displayName: "Rina" },
      message: {
        externalId: messageId,
        text,
        sentAt: new Date().toISOString(),
      },
    });

  const ticketNow = async () => {
    const [row] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.id, ticket.id));

    return row;
  };

  return {
    business,
    discord,
    ticket,
    conversation,
    threadId,
    owner,
    reply,
    ticketNow,
  };
};

describe("a Customer Message in a Conversation with a Ticket", () => {
  afterAll(async () => {
    await close();
  });

  it.each(["open", "in_progress"] as const)(
    "is posted to the %s Ticket's thread and leaves its state alone",
    async (status) => {
      const { business, ticket, conversation, reply, ticketNow } =
        await setUpTicket(status, status === "in_progress");

      const wakesBefore = agentRunWakes.count;

      await expect(reply("1", "Ada kabar?")).resolves.toStrictEqual({
        status: "accepted",
      });

      await expect(ticketNow()).resolves.toMatchObject({ status });
      await expect(operatorCommandsOf(business.id)).resolves.toStrictEqual([
        {
          kind: "post_to_ticket",
          ticketId: ticket.id,
          author: "customer",
          authorName: "Rina",
          text: "Ada kabar?",
        },
      ]);
      await expect(
        db
          .select({ body: messagesTable.body })
          .from(messagesTable)
          .where(eq(messagesTable.conversationId, conversation.id))
      ).resolves.toStrictEqual([{ body: "Ada kabar?" }]);
      expect(agentRunWakes.count).toBe(wakesBefore);
    }
  );

  it.each(["waiting_on_customer", "resolved"] as const)(
    "moves a %s Ticket back to In progress with the same Owner",
    async (status) => {
      const { business, ticket, owner, reply, ticketNow } = await setUpTicket(
        status,
        true
      );

      await reply("1", "Ini fotonya.");

      await expect(ticketNow()).resolves.toMatchObject({
        status: "in_progress",
        ownerId: owner.id,
        resolvedAt: null,
      });
      await expect(operatorCommandsOf(business.id)).resolves.toStrictEqual([
        {
          kind: "post_to_ticket",
          ticketId: ticket.id,
          author: "customer",
          authorName: "Rina",
          text: "Ini fotonya.",
        },
        {
          kind: "update_ticket",
          ticketId: ticket.id,
          ticketNumber: "TCK-1001",
          status: "in_progress",
          ownerName: "Ayu",
          approvalPending: false,
        },
      ]);
      await expect(
        db
          .select({ type: eventsTable.type, data: eventsTable.data })
          .from(eventsTable)
          .where(eq(eventsTable.subjectId, ticket.id))
      ).resolves.toStrictEqual([
        { type: "ticket.reopened", data: { from: status, to: "in_progress" } },
      ]);
    }
  );

  it("keeps a Customer Message out of a Closed Ticket", async () => {
    const { business, reply, ticketNow } = await setUpTicket("closed", true);

    await expect(reply("1", "Terima kasih")).resolves.toStrictEqual({
      status: "accepted",
    });

    await expect(ticketNow()).resolves.toMatchObject({ status: "closed" });
    await expect(operatorCommandsOf(business.id)).resolves.toStrictEqual([]);
  });

  it("posts a resent Customer Message once", async () => {
    const { business, reply } = await setUpTicket("in_progress", true);

    await reply("1", "Ada kabar?");

    await expect(reply("1", "Ada kabar?")).resolves.toStrictEqual({
      status: "duplicate",
    });
    await expect(operatorCommandsOf(business.id)).resolves.toHaveLength(1);
  });

  it("reaches the Operator in the Ticket's thread", async () => {
    const { discord, threadId, reply } = await setUpTicket("in_progress", true);

    const streaming = new AbortController();

    const stream = await clientFor(discord.key).outbox.stream(undefined, {
      signal: streaming.signal,
    });

    await reply("1", "Ada kabar?");

    const { value } = await stream.next();
    streaming.abort();

    expect(value).toMatchObject({
      kind: "post_to_ticket",
      threadId,
      author: "customer",
      authorName: "Rina",
      text: "Ada kabar?",
    });
  });
});
