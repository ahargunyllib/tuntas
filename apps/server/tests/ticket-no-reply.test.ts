import {
  businessesTable,
  conversationsTable,
  customersTable,
  eventsTable,
  outboxCommandsTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId, TicketId } from "@tuntas/db";
import { and, asc, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { moveNextTicketWithoutReply } from "../src/modules/tickets/service.ts";
import type { TicketWithoutReply } from "../src/modules/tickets/service.ts";
import { createHarness, createTicketInThread } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, clientFor, close } = createHarness();

const ayu = { externalId: "discord-ayu", displayName: "Ayu" };

const DAY_MS = 24 * 60 * 60 * 1000;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

const moveAllWithoutReply = async (
  moved: TicketWithoutReply[] = []
): Promise<TicketWithoutReply[]> => {
  const next = await moveNextTicketWithoutReply(db);

  return next === null ? moved : await moveAllWithoutReply([...moved, next]);
};

const ticketUpdatesFor = async (businessId: BusinessId) => {
  const rows = await db
    .select({ payload: outboxCommandsTable.payload })
    .from(outboxCommandsTable)
    .where(
      and(
        eq(outboxCommandsTable.businessId, businessId),
        eq(outboxCommandsTable.channel, "discord"),
        eq(outboxCommandsTable.kind, "update_ticket")
      )
    )
    .orderBy(asc(outboxCommandsTable.sequence));

  return rows.map(({ payload }) => payload);
};

const eventTypesOf = async (ticketId: TicketId) => {
  const rows = await db
    .select({ type: eventsTable.type, data: eventsTable.data })
    .from(eventsTable)
    .where(eq(eventsTable.subjectId, ticketId))
    .orderBy(asc(eventsTable.occurredAt));

  return rows;
};

const setUpClaimed = async (ticketNoReplyDays?: number) => {
  const { business, telegram, discord } = await createBusinessWithConnections(
    db,
    "Toko Contoh"
  );

  if (ticketNoReplyDays !== undefined) {
    await db
      .update(businessesTable)
      .set({ ticketNoReplyDays })
      .where(eq(businessesTable.id, business.id));
  }

  const { ticket, conversation, threadId, chatId } = await createTicketInThread(
    db,
    business.id
  );

  const operators = clientFor(discord.key).operatorChannel;
  await operators.claimTicket({ threadId, operator: ayu });

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(eq(customersTable.id, conversation.customerId));

  const move = async (to: "wait_on_customer" | "resolve") =>
    await operators.moveTicket({ threadId, operator: ayu, move: to });

  const customerReplies = async (text: string) =>
    await clientFor(telegram.key).customerChannel.receiveMessage({
      chat: { externalId: chatId },
      sender: { externalId: customer.externalUserId, displayName: "Rina" },
      message: {
        externalId: crypto.randomUUID(),
        text,
        sentAt: new Date().toISOString(),
      },
    });

  const backdate = async (
    changes: Partial<
      Pick<
        typeof ticketsTable.$inferInsert,
        "waitingOnCustomerAt" | "resolvedAt"
      >
    >
  ) => {
    await db
      .update(ticketsTable)
      .set(changes)
      .where(eq(ticketsTable.id, ticket.id));
  };

  const ticketNow = async () => {
    const [row] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.id, ticket.id));

    return row;
  };

  const conversationsOfCustomer = async () =>
    await db
      .select({
        id: conversationsTable.id,
        status: conversationsTable.status,
        outcome: conversationsTable.outcome,
      })
      .from(conversationsTable)
      .where(eq(conversationsTable.customerId, customer.id))
      .orderBy(asc(conversationsTable.createdAt));

  return {
    business,
    ticket,
    conversation,
    move,
    customerReplies,
    backdate,
    ticketNow,
    conversationsOfCustomer,
  };
};

describe("Tickets without a Customer reply", () => {
  afterAll(async () => {
    await close();
  });

  it("resolves a Ticket left Waiting on customer for N days and updates its card", async () => {
    const { business, ticket, move, backdate, ticketNow } =
      await setUpClaimed();

    await move("wait_on_customer");

    const waiting = await ticketNow();

    expect(waiting.waitingOnCustomerAt).toBeInstanceOf(Date);

    await backdate({ waitingOnCustomerAt: daysAgo(3.1) });
    await moveAllWithoutReply();

    const resolved = await ticketNow();

    expect(resolved).toMatchObject({
      status: "resolved",
      waitingOnCustomerAt: null,
    });
    expect(resolved.resolvedAt).toBeInstanceOf(Date);
    await expect(eventTypesOf(ticket.id)).resolves.toMatchObject([
      { type: "ticket.claimed" },
      { type: "ticket.waiting_on_customer" },
      { type: "ticket.resolved", data: { reason: "no_customer_reply" } },
    ]);
    await expect(ticketUpdatesFor(business.id)).resolves.toMatchObject([
      { status: "in_progress" },
      { status: "waiting_on_customer" },
      { status: "resolved", ownerName: "Ayu" },
    ]);
  });

  it("closes a Resolved Ticket after N days, which ends its Conversation, so the Customer's next Message starts a new one", async () => {
    const {
      business,
      move,
      backdate,
      ticketNow,
      customerReplies,
      conversationsOfCustomer,
    } = await setUpClaimed();

    await move("resolve");
    await backdate({ resolvedAt: daysAgo(3.1) });

    await moveAllWithoutReply();

    const closed = await ticketNow();

    expect(closed.status).toBe("closed");
    expect(closed.closedAt).toBeInstanceOf(Date);
    await expect(ticketUpdatesFor(business.id)).resolves.toMatchObject([
      { status: "in_progress" },
      { status: "resolved" },
      { status: "closed", ownerName: "Ayu" },
    ]);

    await customerReplies("Hi again, a new question");

    await expect(conversationsOfCustomer()).resolves.toMatchObject([
      { status: "closed", outcome: "escalated" },
      { status: "open" },
    ]);
  });

  it("waits each Business's own number of days", async () => {
    const quick = await setUpClaimed(1);
    const standard = await setUpClaimed();
    await quick.move("wait_on_customer");
    await standard.move("wait_on_customer");
    await quick.backdate({ waitingOnCustomerAt: daysAgo(2) });
    await standard.backdate({ waitingOnCustomerAt: daysAgo(2) });

    await moveAllWithoutReply();

    await expect(quick.ticketNow()).resolves.toMatchObject({
      status: "resolved",
    });
    await expect(standard.ticketNow()).resolves.toMatchObject({
      status: "waiting_on_customer",
    });
  });

  it("stops both moves when the Customer replies within N days", async () => {
    const waiting = await setUpClaimed();
    const resolved = await setUpClaimed();
    await waiting.move("wait_on_customer");
    await resolved.move("resolve");
    await waiting.backdate({ waitingOnCustomerAt: daysAgo(2) });
    await resolved.backdate({ resolvedAt: daysAgo(2) });

    await waiting.customerReplies("Here is the photo you asked for");
    await resolved.customerReplies("It broke again");
    await moveAllWithoutReply();

    await expect(waiting.ticketNow()).resolves.toMatchObject({
      status: "in_progress",
      waitingOnCustomerAt: null,
    });
    await expect(resolved.ticketNow()).resolves.toMatchObject({
      status: "in_progress",
      resolvedAt: null,
    });
  });
});
