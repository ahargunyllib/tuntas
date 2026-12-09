import {
  businessesTable,
  eventsTable,
  outboxCommandsTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId, TicketId } from "@tuntas/db";
import { and, asc, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { remindNextUnclaimedTicket } from "../src/modules/tickets/service.ts";
import type { RemindedTicket } from "../src/modules/tickets/service.ts";
import { createHarness, createTicketInThread } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, clientFor, close } = createHarness();

const ayu = { externalId: "discord-ayu", displayName: "Ayu" };

const MINUTE_MS = 60 * 1000;

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * MINUTE_MS);

const remindAll = async (
  reminded: RemindedTicket[] = []
): Promise<RemindedTicket[]> => {
  const next = await remindNextUnclaimedTicket(db);

  return next === null ? reminded : await remindAll([...reminded, next]);
};

const remindedOf = async (ticketId: TicketId) => {
  const reminded = await remindAll();

  return reminded.filter((ticket) => ticket.ticketId === ticketId);
};

const remindersFor = async (businessId: BusinessId) => {
  const rows = await db
    .select({ payload: outboxCommandsTable.payload })
    .from(outboxCommandsTable)
    .where(
      and(
        eq(outboxCommandsTable.businessId, businessId),
        eq(outboxCommandsTable.kind, "remind_unclaimed_ticket")
      )
    )
    .orderBy(asc(outboxCommandsTable.sequence));

  return rows.map(({ payload }) => payload);
};

const setUp = async (ticketUnclaimedMinutes?: number) => {
  const { business, discord } = await createBusinessWithConnections(
    db,
    "Toko Contoh"
  );

  if (ticketUnclaimedMinutes !== undefined) {
    await db
      .update(businessesTable)
      .set({ ticketUnclaimedMinutes })
      .where(eq(businessesTable.id, business.id));
  }

  const { ticket, threadId } = await createTicketInThread(db, business.id);

  const queuedMinutesAgo = async (minutes: number) => {
    await db
      .update(ticketsTable)
      .set({ queuedAt: minutesAgo(minutes) })
      .where(eq(ticketsTable.id, ticket.id));
  };

  return {
    business,
    ticket,
    threadId,
    operators: clientFor(discord.key).operatorChannel,
    queuedMinutesAgo,
  };
};

describe("unclaimed Ticket reminders", () => {
  afterAll(async () => {
    await close();
  });

  it("reminds the Operators once about a Ticket left Open past the Business's limit", async () => {
    const { business, ticket, queuedMinutesAgo } = await setUp();
    await queuedMinutesAgo(31);

    await expect(remindedOf(ticket.id)).resolves.toStrictEqual([
      { ticketId: ticket.id, businessId: business.id, waitedMinutes: 30 },
    ]);
    await expect(remindedOf(ticket.id)).resolves.toStrictEqual([]);

    await expect(remindersFor(business.id)).resolves.toStrictEqual([
      { ticketId: ticket.id, ticketNumber: "TCK-1001", waitedMinutes: 30 },
    ]);
    await expect(
      db
        .select({ type: eventsTable.type, data: eventsTable.data })
        .from(eventsTable)
        .where(eq(eventsTable.subjectId, ticket.id))
    ).resolves.toStrictEqual([
      { type: "ticket.unclaimed_reminder_sent", data: { waitedMinutes: 30 } },
    ]);
  });

  it("doesn't remind about a Ticket within the limit", async () => {
    const { business, ticket, queuedMinutesAgo } = await setUp();
    await queuedMinutesAgo(29);

    await expect(remindedOf(ticket.id)).resolves.toStrictEqual([]);
    await expect(remindersFor(business.id)).resolves.toStrictEqual([]);
  });

  it("doesn't remind about a claimed Ticket", async () => {
    const { ticket, threadId, operators, queuedMinutesAgo } = await setUp();
    await operators.claimTicket({ threadId, operator: ayu });
    await queuedMinutesAgo(120);

    await expect(remindedOf(ticket.id)).resolves.toStrictEqual([]);
  });

  it("waits as long as the Business sets", async () => {
    const { ticket, queuedMinutesAgo } = await setUp(120);
    await queuedMinutesAgo(90);

    await expect(remindedOf(ticket.id)).resolves.toStrictEqual([]);

    await queuedMinutesAgo(121);

    await expect(remindedOf(ticket.id)).resolves.toMatchObject([
      { waitedMinutes: 120 },
    ]);
  });

  it("reminds again about a released Ticket, counting from its release", async () => {
    const { ticket, threadId, operators, queuedMinutesAgo } = await setUp();
    await queuedMinutesAgo(45);
    await remindAll();

    await operators.claimTicket({ threadId, operator: ayu });
    await operators.moveTicket({ threadId, operator: ayu, move: "release" });

    await expect(remindedOf(ticket.id)).resolves.toStrictEqual([]);

    await queuedMinutesAgo(31);

    await expect(remindedOf(ticket.id)).resolves.toHaveLength(1);
  });
});
