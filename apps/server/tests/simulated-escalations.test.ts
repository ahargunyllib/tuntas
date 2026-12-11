import { messagesTable, parseId, ticketsTable } from "@tuntas/db";
import { SIMULATED_BUSINESSES } from "@tuntas/simulation";
import { seedSimulatedBusinesses } from "@tuntas/simulation/seed";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const [rumahRapi] = SIMULATED_BUSINESSES;
const [escalation] = rumahRapi.escalations;
const ticketId = parseId("ticket", escalation.id);

const unlinkOperator = async () => {
  const [ticket] = await db
    .update(ticketsTable)
    .set({ ownerId: null })
    .where(eq(ticketsTable.id, ticketId))
    .returning();

  await db
    .update(messagesTable)
    .set({ operatorId: null })
    .where(eq(messagesTable.conversationId, ticket.conversationId));
};

describe("seeded escalated Tickets", () => {
  afterAll(async () => {
    await close();
  });

  it("open in the console with the Operator who answered, even when seeded before the Operator was", async () => {
    await seedSimulatedBusinesses(db);
    await unlinkOperator();
    await seedSimulatedBusinesses(db);

    const client = await consoleClientFor(rumahRapi.id);
    const ticketNumber = `TCK-${escalation.number}`;

    const ticket = await client.console.tickets.get({ ticketNumber });

    expect(ticket).toMatchObject({
      ticketNumber,
      status: "closed",
      ownerName: rumahRapi.operator.displayName,
      customerName: escalation.customerName,
    });

    const conversation = await client.console.conversations.get({
      conversationId: ticket.conversationId,
    });

    expect(conversation).toMatchObject({
      ticketNumber,
      outcome: "escalated",
      messages: [
        { author: "customer", body: escalation.customerMessage },
        {
          author: "operator",
          body: escalation.operatorReply,
          operatorName: rumahRapi.operator.displayName,
        },
      ],
    });
  });
});
