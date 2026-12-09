import {
  eventsTable,
  internalNotesTable,
  messagesTable,
  operatorsTable,
  outboxCommandsTable,
  ticketsTable,
} from "@tuntas/db";
import type { BusinessId, TicketId } from "@tuntas/db";
import { and, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { modelAnswering, REPLY } from "./fake-model.ts";
import { createHarness, createTicketInThread } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, outboxRelay, tools, clientFor, close } = createHarness();

const ayu = { externalId: "discord-ayu", displayName: "Ayu" };
const budi = { externalId: "discord-budi", displayName: "Budi" };

const operatorMessage = (externalId: string, text: string) => ({
  externalId,
  text,
  sentAt: new Date().toISOString(),
});

const commandsFor = async (
  businessId: BusinessId,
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

const notesOn = async (ticketId: TicketId) =>
  await db
    .select()
    .from(internalNotesTable)
    .where(eq(internalNotesTable.ticketId, ticketId));

const ticketRow = async (ticketId: TicketId) => {
  const [row] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.id, ticketId));

  return row;
};

const eventsOn = async (ticketId: TicketId) =>
  await db
    .select({ type: eventsTable.type, data: eventsTable.data })
    .from(eventsTable)
    .where(eq(eventsTable.subjectId, ticketId))
    .orderBy(eventsTable.occurredAt);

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

  it("declares a wrong key and a key for another Channel as typed errors", async () => {
    const { telegram, threadId } = await setUp();

    await expect(
      clientFor("not-a-key").operatorChannel.claimTicket({
        threadId,
        operator: ayu,
      })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", defined: true });
    await expect(
      clientFor(telegram.key).operatorChannel.postMessage({
        threadId,
        operator: ayu,
        message: operatorMessage("m-1", "Hello"),
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", defined: true });
    await expect(
      clientFor("not-a-key").outbox.ack({
        commandId: "out_00000000000000000000",
        outcome: { ok: true },
      })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", defined: true });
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

  it("claims one Ticket after another through the same Discord connection", async () => {
    const { business, client, threadId } = await setUp();
    const second = await createTicketInThread(db, business.id, 1002);

    await client.operatorChannel.claimTicket({ threadId, operator: ayu });
    await client.operatorChannel.claimTicket({
      threadId: second.threadId,
      operator: budi,
    });

    await expect(commandsFor(business.id, "discord")).resolves.toMatchObject([
      { kind: "update_ticket", payload: { ownerName: "Ayu" } },
      { kind: "update_ticket", payload: { ownerName: "Budi" } },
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

  it("refuses to claim a Closed Ticket, owned or not", async () => {
    const unowned = await setUp();
    const owned = await setUp();
    await owned.client.operatorChannel.claimTicket({
      threadId: owned.threadId,
      operator: ayu,
    });
    await db
      .update(ticketsTable)
      .set({ status: "closed" })
      .where(eq(ticketsTable.id, unowned.ticket.id));
    await db
      .update(ticketsTable)
      .set({ status: "closed" })
      .where(eq(ticketsTable.id, owned.ticket.id));

    await expect(
      unowned.client.operatorChannel.claimTicket({
        threadId: unowned.threadId,
        operator: budi,
      })
    ).rejects.toMatchObject({
      code: "TICKET_NOT_CLAIMABLE",
      data: { ticketNumber: "TCK-1001", status: "closed" },
    });
    await expect(
      owned.client.operatorChannel.claimTicket({
        threadId: owned.threadId,
        operator: budi,
      })
    ).rejects.toMatchObject({
      code: "TICKET_NOT_CLAIMABLE",
      data: { ticketNumber: "TCK-1001", status: "closed" },
    });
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
    await expect(
      client.operatorChannel.moveTicket({
        threadId: "no-such-thread",
        operator: ayu,
        move: "resolve",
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

  it("stores another operator's message as an internal note and never sends it to the customer", async () => {
    const { business, client, conversation, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.postMessage({
        threadId,
        operator: budi,
        message: operatorMessage("m-2", "Check the courier first"),
      })
    ).resolves.toStrictEqual({ visibility: "internal_note" });

    const [author] = await db
      .select()
      .from(operatorsTable)
      .where(
        and(
          eq(operatorsTable.businessId, business.id),
          eq(operatorsTable.externalUserId, budi.externalId)
        )
      );

    await expect(notesOn(ticket.id)).resolves.toMatchObject([
      {
        businessId: business.id,
        operatorId: author.id,
        body: "Check the courier first",
        externalChannel: "discord",
        externalMessageId: "m-2",
      },
    ]);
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

  it("stores a note written before anyone claims the ticket", async () => {
    const { business, client, ticket, threadId } = await setUp();

    await expect(
      client.operatorChannel.postMessage({
        threadId,
        operator: budi,
        message: operatorMessage("m-3", "Customer called twice"),
      })
    ).resolves.toStrictEqual({ visibility: "internal_note" });

    await expect(notesOn(ticket.id)).resolves.toMatchObject([
      { body: "Customer called twice" },
    ]);
    await expect(commandsFor(business.id, "telegram")).resolves.toStrictEqual(
      []
    );
  });

  it("stores a resent internal note once", async () => {
    const { client, ticket, threadId } = await setUp();

    const note = {
      threadId,
      operator: budi,
      message: operatorMessage("m-4", "Refund approved by finance"),
    };

    await client.operatorChannel.postMessage(note);
    await expect(
      client.operatorChannel.postMessage(note)
    ).resolves.toStrictEqual({ visibility: "internal_note" });

    await expect(notesOn(ticket.id)).resolves.toHaveLength(1);
  });

  it("keeps internal notes from the AI, which gets no Agent run once the Conversation has a Ticket", async () => {
    const { business, client, conversation, ticket, threadId } = await setUp();
    await client.operatorChannel.postMessage({
      threadId,
      operator: budi,
      message: operatorMessage("m-5", "Internal: margin on this order is thin"),
    });
    await db
      .update(ticketsTable)
      .set({ status: "resolved", resolvedAt: new Date() })
      .where(eq(ticketsTable.id, ticket.id));
    await db.insert(messagesTable).values({
      businessId: business.id,
      conversationId: conversation.id,
      author: "customer",
      body: "Is there anything else I need to do?",
    });

    const model = modelAnswering(REPLY);

    await expect(
      runConversation(
        {
          db,
          model,
          outboxRelay,
          tools,
          settings: { quietMs: 0, runTimeoutMs: 5000, retryDelaysMs: [0, 0] },
        },
        conversation.id,
        new AbortController().signal
      )
    ).resolves.toBe("not_due");
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("lets the Owner release a Ticket back to the queue, where another Operator claims it", async () => {
    const { business, client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.moveTicket({
        threadId,
        operator: ayu,
        move: "release",
      })
    ).resolves.toStrictEqual({ ticketNumber: "TCK-1001", status: "open" });

    await expect(ticketRow(ticket.id)).resolves.toMatchObject({
      status: "open",
      ownerId: null,
      claimedAt: null,
    });
    await expect(commandsFor(business.id, "discord")).resolves.toMatchObject([
      { payload: { status: "in_progress", ownerName: "Ayu" } },
      {
        kind: "update_ticket",
        payload: { ticketNumber: "TCK-1001", status: "open", ownerName: null },
      },
    ]);
    await expect(
      client.operatorChannel.claimTicket({ threadId, operator: budi })
    ).resolves.toStrictEqual({ ticketNumber: "TCK-1001" });
    await expect(eventsOn(ticket.id)).resolves.toMatchObject([
      { type: "ticket.claimed" },
      { type: "ticket.released" },
      { type: "ticket.claimed" },
    ]);
  });

  it("lets the Owner wait on the Customer and keeps them as Owner", async () => {
    const { business, client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });
    const { ownerId } = await ticketRow(ticket.id);

    await expect(
      client.operatorChannel.moveTicket({
        threadId,
        operator: ayu,
        move: "wait_on_customer",
      })
    ).resolves.toStrictEqual({
      ticketNumber: "TCK-1001",
      status: "waiting_on_customer",
    });

    await expect(ticketRow(ticket.id)).resolves.toMatchObject({
      status: "waiting_on_customer",
      ownerId,
    });
    await expect(commandsFor(business.id, "discord")).resolves.toMatchObject([
      { payload: { status: "in_progress" } },
      { payload: { status: "waiting_on_customer", ownerName: "Ayu" } },
    ]);
    await expect(eventsOn(ticket.id)).resolves.toMatchObject([
      { type: "ticket.claimed" },
      { type: "ticket.waiting_on_customer", data: { operatorId: ownerId } },
    ]);
  });

  it("lets the Owner resolve a Ticket and records when", async () => {
    const { business, client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.moveTicket({
        threadId,
        operator: ayu,
        move: "resolve",
      })
    ).resolves.toStrictEqual({ ticketNumber: "TCK-1001", status: "resolved" });

    const resolved = await ticketRow(ticket.id);
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolvedAt).toBeInstanceOf(Date);
    await expect(commandsFor(business.id, "discord")).resolves.toMatchObject([
      { payload: { status: "in_progress" } },
      { payload: { status: "resolved", ownerName: "Ayu" } },
    ]);
    await expect(eventsOn(ticket.id)).resolves.toMatchObject([
      { type: "ticket.claimed" },
      { type: "ticket.resolved" },
    ]);
  });

  it("lets only the Owner move a Ticket and names them", async () => {
    const { business, client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });
    await client.operatorChannel.postMessage({
      threadId,
      operator: budi,
      message: operatorMessage("m-6", "I can take this"),
    });

    await Promise.all(
      [budi, { externalId: "discord-citra", displayName: "Citra" }].map(
        async (operator) => {
          await expect(
            client.operatorChannel.moveTicket({
              threadId,
              operator,
              move: "resolve",
            })
          ).rejects.toMatchObject({
            code: "TICKET_OWNED_BY_ANOTHER_OPERATOR",
            data: { ticketNumber: "TCK-1001", ownerName: "Ayu" },
          });
        }
      )
    );

    await expect(ticketRow(ticket.id)).resolves.toMatchObject({
      status: "in_progress",
    });
    await expect(commandsFor(business.id, "discord")).resolves.toHaveLength(1);
  });

  it("moves only an In progress Ticket", async () => {
    const { client, threadId } = await setUp();

    await expect(
      client.operatorChannel.moveTicket({
        threadId,
        operator: ayu,
        move: "release",
      })
    ).rejects.toMatchObject({
      code: "TICKET_NOT_IN_PROGRESS",
      data: { ticketNumber: "TCK-1001", status: "open" },
    });

    await client.operatorChannel.claimTicket({ threadId, operator: ayu });
    await client.operatorChannel.moveTicket({
      threadId,
      operator: ayu,
      move: "resolve",
    });

    await expect(
      client.operatorChannel.moveTicket({
        threadId,
        operator: ayu,
        move: "wait_on_customer",
      })
    ).rejects.toMatchObject({
      code: "TICKET_NOT_IN_PROGRESS",
      data: { ticketNumber: "TCK-1001", status: "resolved" },
    });
  });

  it("lets any Operator change an Open Ticket's urgency and records who did", async () => {
    const { business, client, ticket, threadId } = await setUp();

    await expect(
      client.operatorChannel.setTicketUrgency({
        threadId,
        operator: ayu,
        urgency: "high",
      })
    ).resolves.toStrictEqual({
      ticketNumber: "TCK-1001",
      urgency: "high",
      changed: true,
    });

    const [registered] = await db
      .select({ id: operatorsTable.id })
      .from(operatorsTable)
      .where(
        and(
          eq(operatorsTable.businessId, business.id),
          eq(operatorsTable.externalUserId, ayu.externalId)
        )
      );

    await expect(ticketRow(ticket.id)).resolves.toMatchObject({
      status: "open",
      ownerId: null,
      urgency: "high",
    });
    await expect(eventsOn(ticket.id)).resolves.toStrictEqual([
      {
        type: "ticket.urgency_changed",
        data: { from: "normal", to: "high", operatorId: registered.id },
      },
    ]);
    await expect(commandsFor(business.id, "discord")).resolves.toMatchObject([
      {
        kind: "change_ticket_urgency",
        payload: { ticketId: ticket.id, urgency: "high", changedBy: "Ayu" },
      },
      {
        kind: "post_to_ticket",
        payload: {
          author: "system",
          text: "Ayu changed the urgency from Normal to High.",
        },
      },
    ]);
  });

  it("lets an Operator who isn't the Owner change an In progress Ticket's urgency", async () => {
    const { client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.setTicketUrgency({
        threadId,
        operator: budi,
        urgency: "low",
      })
    ).resolves.toMatchObject({ urgency: "low", changed: true });

    await expect(ticketRow(ticket.id)).resolves.toMatchObject({
      status: "in_progress",
      urgency: "low",
    });
  });

  it("changes nothing when the Ticket already has that urgency", async () => {
    const { business, client, ticket, threadId } = await setUp();

    await expect(
      client.operatorChannel.setTicketUrgency({
        threadId,
        operator: ayu,
        urgency: "normal",
      })
    ).resolves.toStrictEqual({
      ticketNumber: "TCK-1001",
      urgency: "normal",
      changed: false,
    });

    await expect(eventsOn(ticket.id)).resolves.toStrictEqual([]);
    await expect(commandsFor(business.id, "discord")).resolves.toStrictEqual(
      []
    );
  });

  it("changes the urgency only of a Ticket in the Queue", async () => {
    const { client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });
    await client.operatorChannel.moveTicket({
      threadId,
      operator: ayu,
      move: "resolve",
    });

    await expect(
      client.operatorChannel.setTicketUrgency({
        threadId,
        operator: ayu,
        urgency: "high",
      })
    ).rejects.toMatchObject({
      code: "TICKET_NOT_IN_QUEUE",
      data: { ticketNumber: "TCK-1001", status: "resolved" },
    });
    await expect(ticketRow(ticket.id)).resolves.toMatchObject({
      urgency: "normal",
    });
  });

  it("lets any Operator assign an Open Ticket, which makes the assignee its Owner", async () => {
    const { business, client, ticket, threadId } = await setUp();

    await expect(
      client.operatorChannel.assignTicket({
        threadId,
        operator: ayu,
        assignee: budi,
      })
    ).resolves.toStrictEqual({
      ticketNumber: "TCK-1001",
      ownerName: "Budi",
      changed: true,
    });

    const operators = await db
      .select({ id: operatorsTable.id, name: operatorsTable.displayName })
      .from(operatorsTable)
      .where(eq(operatorsTable.businessId, business.id));

    const idOf = (name: string) =>
      operators.find((operator) => operator.name === name)?.id;

    const assigned = await ticketRow(ticket.id);
    expect(assigned).toMatchObject({
      status: "in_progress",
      ownerId: idOf("Budi"),
    });
    expect(assigned.claimedAt).toBeInstanceOf(Date);
    await expect(eventsOn(ticket.id)).resolves.toStrictEqual([
      {
        type: "ticket.assigned",
        data: {
          operatorId: idOf("Ayu"),
          assigneeId: idOf("Budi"),
          from: "open",
        },
      },
    ]);
    await expect(commandsFor(business.id, "discord")).resolves.toMatchObject([
      {
        kind: "update_ticket",
        payload: { status: "in_progress", ownerName: "Budi" },
      },
      {
        kind: "post_to_ticket",
        payload: { text: "Ayu assigned TCK-1001 to Budi." },
      },
    ]);
  });

  it("lets the Owner hand an In progress Ticket to another Operator, who then owns its moves", async () => {
    const { client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });
    const { claimedAt } = await ticketRow(ticket.id);

    await expect(
      client.operatorChannel.assignTicket({
        threadId,
        operator: ayu,
        assignee: budi,
      })
    ).resolves.toMatchObject({ ownerName: "Budi", changed: true });

    await expect(ticketRow(ticket.id)).resolves.toMatchObject({
      status: "in_progress",
      claimedAt,
    });
    await expect(
      client.operatorChannel.moveTicket({
        threadId,
        operator: ayu,
        move: "resolve",
      })
    ).rejects.toMatchObject({
      code: "TICKET_OWNED_BY_ANOTHER_OPERATOR",
      data: { ownerName: "Budi" },
    });
    await expect(
      client.operatorChannel.moveTicket({
        threadId,
        operator: budi,
        move: "resolve",
      })
    ).resolves.toMatchObject({ status: "resolved" });
    await expect(eventsOn(ticket.id)).resolves.toMatchObject([
      { type: "ticket.claimed" },
      { type: "ticket.assigned", data: { from: "in_progress" } },
      { type: "ticket.resolved" },
    ]);
  });

  it("lets only the Owner assign an In progress Ticket", async () => {
    const { business, client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.assignTicket({
        threadId,
        operator: budi,
        assignee: budi,
      })
    ).rejects.toMatchObject({
      code: "TICKET_OWNED_BY_ANOTHER_OPERATOR",
      data: { ticketNumber: "TCK-1001", ownerName: "Ayu" },
    });
    await expect(eventsOn(ticket.id)).resolves.toMatchObject([
      { type: "ticket.claimed" },
    ]);
    await expect(commandsFor(business.id, "discord")).resolves.toHaveLength(1);
  });

  it("changes nothing when the assignee already owns the Ticket", async () => {
    const { business, client, ticket, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.assignTicket({
        threadId,
        operator: ayu,
        assignee: ayu,
      })
    ).resolves.toStrictEqual({
      ticketNumber: "TCK-1001",
      ownerName: "Ayu",
      changed: false,
    });
    await expect(eventsOn(ticket.id)).resolves.toHaveLength(1);
    await expect(commandsFor(business.id, "discord")).resolves.toHaveLength(1);
  });

  it("assigns only a Ticket in the Queue", async () => {
    const { client, threadId } = await setUp();
    await client.operatorChannel.claimTicket({ threadId, operator: ayu });
    await client.operatorChannel.moveTicket({
      threadId,
      operator: ayu,
      move: "wait_on_customer",
    });

    await expect(
      client.operatorChannel.assignTicket({
        threadId,
        operator: ayu,
        assignee: budi,
      })
    ).rejects.toMatchObject({
      code: "TICKET_NOT_IN_QUEUE",
      data: { ticketNumber: "TCK-1001", status: "waiting_on_customer" },
    });
  });
});
