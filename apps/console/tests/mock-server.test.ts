import { createRouterClient } from "@orpc/server";
import { describe, expect, it } from "vite-plus/test";

import { createMockRouter } from "../src/shared/lib/mock-server/router.ts";

const createClient = () => createRouterClient(createMockRouter());

describe(createMockRouter, () => {
  it("serves seeded conversations and tickets that satisfy the contract", async () => {
    const client = createClient();
    const { conversations } = await client.console.conversations.list({});

    expect(conversations.length).toBeGreaterThan(0);

    await Promise.all(
      conversations.map(async ({ conversationId }) => {
        const found = await client.console.conversations.get({
          conversationId,
        });

        expect(found.messages).toHaveLength(found.messageCount);
      })
    );

    const ticketNumbers = conversations.flatMap(({ ticketNumber }) =>
      ticketNumber === null ? [] : [ticketNumber]
    );

    expect(ticketNumbers.length).toBeGreaterThan(0);

    const tickets = await Promise.all(
      ticketNumbers.map(
        async (ticketNumber) =>
          await client.console.tickets.get({ ticketNumber })
      )
    );

    expect(tickets.map((ticket) => ticket.ticketNumber)).toStrictEqual(
      ticketNumbers
    );
  });

  it("puts Open and In progress tickets in the queue, by urgency then oldest first", async () => {
    const queue = await createClient().console.tickets.queue();

    expect(
      queue.map(({ ticketNumber, status, urgency }) => ({
        ticketNumber,
        status,
        urgency,
      }))
    ).toStrictEqual([
      { ticketNumber: "TCK-1004", status: "open", urgency: "high" },
      { ticketNumber: "TCK-1003", status: "in_progress", urgency: "normal" },
      { ticketNumber: "TCK-1005", status: "open", urgency: "normal" },
      { ticketNumber: "TCK-1006", status: "open", urgency: "low" },
    ]);
  });

  it("keeps the replaced knowledge document text for later reads", async () => {
    const client = createClient();

    await client.console.knowledge.replace({ body: "  ## Returns\n\nNone.  " });

    await expect(client.console.knowledge.get()).resolves.toMatchObject({
      body: "## Returns\n\nNone.",
    });
  });

  it("answers TICKET_NOT_FOUND for a ticket number it doesn't know", async () => {
    await expect(
      createClient().console.tickets.get({ ticketNumber: "TCK-9999" })
    ).rejects.toMatchObject({ code: "TICKET_NOT_FOUND", status: 404 });
  });
});
