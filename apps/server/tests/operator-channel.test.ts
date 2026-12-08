import {
  eventsTable,
  messagesTable,
  operatorsTable,
  outboxCommandsTable,
  ticketsTable,
} from "@tuntas/db";
import { and, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { createHarness, createTicketInThread } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, clientFor, close } = createHarness();

const ayu = { externalId: "discord-ayu", displayName: "Ayu" };
const budi = { externalId: "discord-budi", displayName: "Budi" };

const operatorMessage = (externalId: string, text: string) => ({
  externalId,
  text,
  sentAt: new Date().toISOString(),
});

const commandsFor = async (
  businessId: string,
  channel: "telegram" | "discord"
) =>
  await db
    .select()
    .from(outboxCommandsTable)
    .where(
      and(
        eq(outboxCommandsTable.businessId, businessId),
        eq(outboxCommandsTable.channel, channel)
      )
    );

const setUp = async () => {
  const { business, telegram, discord } = await createBusinessWithConnections(
    db,
    "Toko Contoh"
  );

  const ticket = await createTicketInThread(db, business.id);

  return {
    business,
    telegram,
    client: clientFor(discord.key),
    ...ticket,
  };
};

describe("operator channel", () => {
  afterAll(async () => {
    await close();
  });

  it("rejects a customer channel connection", async () => {
    const { telegram, threadId } = await setUp();

    await expect(
      clientFor(telegram.key).operatorChannel.claimTicket({
        threadId,
        operator: ayu,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("registers the operator on their first claim and makes them owner", async () => {
    const { business, client, ticket, threadId } = await setUp();

    await expect(
      client.operatorChannel.claimTicket({ threadId, operator: ayu })
    ).resolves.toStrictEqual({ ticketNumber: "TCK-1001" });

    const [operator] = await db
      .select()
      .from(operatorsTable)
      .where(eq(operatorsTable.businessId, business.id));

    const [claimed] = await db
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.id, ticket.id));

    expect(operator).toMatchObject({
      externalUserId: ayu.externalId,
      displayName: "Ayu",
    });
    expect(claimed).toMatchObject({
      ownerId: operator.id,
      status: "in_progress",
    });
    await expect(commandsFor(business.id, "discord")).resolves.toMatchObject([
      {
        kind: "update_ticket",
        payload: {
          ticketId: ticket.id,
          ticketNumber: "TCK-1001",
          status: "in_progress",
          ownerName: "Ayu",
        },
      },
    ]);
    await expect(
      db.select().from(eventsTable).where(eq(eventsTable.subjectId, ticket.id))
    ).resolves.toMatchObject([
      { type: "ticket.claimed", data: { operatorId: operator.id } },
    ]);
  });

  it("tells a second operator who already claimed the ticket", async () => {
    const { client, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.claimTicket({ threadId, operator: budi })
    ).rejects.toMatchObject({
      code: "TICKET_ALREADY_CLAIMED",
      data: { ticketNumber: "TCK-1001", ownerName: "Ayu" },
    });
    await expect(
      client.operatorChannel.claimTicket({ threadId, operator: ayu })
    ).resolves.toStrictEqual({ ticketNumber: "TCK-1001" });
  });

  it("answers not found for a thread without a ticket", async () => {
    const { client } = await setUp();

    await expect(
      client.operatorChannel.claimTicket({
        threadId: "no-such-thread",
        operator: ayu,
      })
    ).rejects.toMatchObject({ code: "TICKET_NOT_FOUND" });
    await expect(
      client.operatorChannel.postMessage({
        threadId: "no-such-thread",
        operator: ayu,
        message: operatorMessage("m-1", "Hello"),
      })
    ).rejects.toMatchObject({ code: "TICKET_NOT_FOUND" });
  });

  it("sends the owner's message to the customer", async () => {
    const { business, client, conversation, chatId, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.postMessage({
        threadId,
        operator: ayu,
        message: operatorMessage("m-1", "Your refund is on its way"),
      })
    ).resolves.toStrictEqual({ visibility: "sent_to_customer" });

    await expect(
      db
        .select()
        .from(messagesTable)
        .where(eq(messagesTable.conversationId, conversation.id))
    ).resolves.toMatchObject([
      {
        author: "operator",
        body: "Your refund is on its way",
        externalMessageId: "m-1",
      },
    ]);
    await expect(commandsFor(business.id, "telegram")).resolves.toMatchObject([
      {
        kind: "send_message",
        payload: { chatId, text: "Your refund is on its way" },
      },
    ]);
  });

  it("keeps another operator's message as an internal note", async () => {
    const { business, client, conversation, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.postMessage({
        threadId,
        operator: budi,
        message: operatorMessage("m-2", "Check the courier first"),
      })
    ).resolves.toStrictEqual({ visibility: "internal_note" });

    await expect(
      db
        .select()
        .from(messagesTable)
        .where(eq(messagesTable.conversationId, conversation.id))
    ).resolves.toStrictEqual([]);
    await expect(commandsFor(business.id, "telegram")).resolves.toStrictEqual(
      []
    );
  });
});
