import { setTimeout as sleep } from "node:timers/promises";

import { createId, eventsTable, outboxCommandsTable } from "@tuntas/db";
import type { OutboxCommandId } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { MAX_DELIVERY_ATTEMPTS } from "../src/modules/outbox/policy.ts";
import {
  enqueueOutboxCommand,
  enqueueOutboxCommands,
} from "../src/modules/outbox/service.ts";
import { createHarness, createTicket } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, outboxRelay, clientFor, close } = createHarness();

const NOTHING_ARRIVES_MS = 200;

const nothingYet = async <T>(promise: Promise<T>) =>
  await Promise.race([promise, sleep(NOTHING_ARRIVES_MS, "nothing" as const)]);

const openStream = async (key: string) => {
  const controller = new AbortController();

  const iterator = await clientFor(key).outbox.stream(undefined, {
    signal: controller.signal,
  });

  const next = async () => {
    const { value } = await iterator.next();

    return value;
  };

  return {
    next,
    close: () => {
      controller.abort();
    },
  };
};

const sendMessage = (text: string) => ({
  kind: "send_message" as const,
  chatId: "chat-1",
  text,
});

const commandRow = async (commandId: OutboxCommandId) => {
  const [row] = await db
    .select()
    .from(outboxCommandsTable)
    .where(eq(outboxCommandsTable.id, commandId));

  return row;
};

describe("outbox", () => {
  afterAll(async () => {
    await close();
  });

  it("delivers a reply to a stored customer message and marks it sent on ack", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const client = clientFor(telegram.key);
    const stream = await openStream(telegram.key);

    await expect(
      client.customerChannel.receiveMessage({
        chat: { externalId: "chat-7" },
        sender: { externalId: "user-7", displayName: "Rina" },
        message: {
          externalId: "1",
          text: "Halo",
          sentAt: new Date().toISOString(),
        },
      })
    ).resolves.toStrictEqual({ status: "accepted" });

    const target = { businessId: business.id, channel: "telegram" as const };

    const commandId = await enqueueOutboxCommand(db, target, {
      kind: "send_message",
      chatId: "chat-7",
      text: "Halo, Rina!",
    });

    outboxRelay.notify(target);

    await expect(stream.next()).resolves.toStrictEqual({
      commandId,
      kind: "send_message",
      chatId: "chat-7",
      text: "Halo, Rina!",
    });
    await expect(
      client.outbox.ack({ commandId, outcome: { ok: true, externalId: "m-1" } })
    ).resolves.toStrictEqual({});

    await expect(commandRow(commandId)).resolves.toMatchObject({
      status: "sent",
      attempts: 1,
    });
    stream.close();
  });

  it("sends the next command only after the previous one is acknowledged", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "telegram" as const };
    const first = await enqueueOutboxCommand(db, target, sendMessage("one"));
    const second = await enqueueOutboxCommand(db, target, sendMessage("two"));
    const client = clientFor(telegram.key);
    const stream = await openStream(telegram.key);

    await expect(stream.next()).resolves.toMatchObject({ commandId: first });

    const following = stream.next();
    await expect(nothingYet(following)).resolves.toBe("nothing");

    await expect(
      client.outbox.ack({ commandId: second, outcome: { ok: true } })
    ).rejects.toMatchObject({ code: "COMMAND_NOT_IN_FLIGHT" });
    await client.outbox.ack({ commandId: first, outcome: { ok: true } });

    await expect(following).resolves.toMatchObject({ commandId: second });
    stream.close();
  });

  it("sends an unacknowledged command again after a reconnect", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "telegram" as const };

    const commandId = await enqueueOutboxCommand(
      db,
      target,
      sendMessage("one")
    );

    const dropped = await openStream(telegram.key);
    await expect(dropped.next()).resolves.toMatchObject({ commandId });
    dropped.close();

    const reconnected = await openStream(telegram.key);
    await expect(reconnected.next()).resolves.toMatchObject({ commandId });
    reconnected.close();
  });

  it("carries only its own connection's commands", async () => {
    const own = await createBusinessWithConnections(db, "Toko Contoh");
    const other = await createBusinessWithConnections(db, "Toko Lain");
    await enqueueOutboxCommand(
      db,
      { businessId: other.business.id, channel: "telegram" },
      sendMessage("not yours")
    );
    await enqueueOutboxCommand(
      db,
      { businessId: own.business.id, channel: "discord" },
      {
        kind: "update_ticket",
        ticketId: createId("ticket"),
        ticketNumber: "TCK-1",
        status: "open",
        ownerName: null,
        approvalPending: false,
      }
    );

    const stream = await openStream(own.telegram.key);
    await expect(nothingYet(stream.next())).resolves.toBe("nothing");
    stream.close();
  });

  it("fills in the ticket thread when the command is sent", async () => {
    const { business, discord } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "discord" as const };
    const { ticket } = await createTicket(db, business.id);

    const opened = await enqueueOutboxCommand(db, target, {
      kind: "open_ticket",
      ticketId: ticket.id,
      ticketNumber: "TCK-1001",
      customerName: "Rina",
      urgency: "normal",
      summary: ticket.handoffSummary,
      previousTicketNumber: null,
      proposedAction: null,
    });

    const posted = await enqueueOutboxCommand(db, target, {
      kind: "post_to_ticket",
      ticketId: ticket.id,
      author: "customer",
      authorName: "Rina",
      text: "Any news?",
    });

    const client = clientFor(discord.key);
    const stream = await openStream(discord.key);

    await expect(stream.next()).resolves.toMatchObject({
      commandId: opened,
      kind: "open_ticket",
    });
    await client.outbox.ack({
      commandId: opened,
      outcome: { ok: true, externalId: "thread-99" },
    });

    await expect(stream.next()).resolves.toStrictEqual({
      commandId: posted,
      kind: "post_to_ticket",
      threadId: "thread-99",
      author: "customer",
      authorName: "Rina",
      text: "Any news?",
    });
    stream.close();
  });

  it("sends a Ticket card stored before urgency reasons with an empty reason", async () => {
    const { business, discord } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const { ticket } = await createTicket(db, business.id);

    const storedSummary = {
      customerWants: "A refund",
      aiChecked: [],
      escalationReason: "Refunds need a person",
      suggestedNextSteps: [],
      toolCalls: [],
    };

    const [stored] = await db
      .insert(outboxCommandsTable)
      .values({
        businessId: business.id,
        channel: "discord",
        kind: "open_ticket",
        payload: {
          ticketId: ticket.id,
          ticketNumber: "TCK-1001",
          customerName: "Rina",
          urgency: "normal",
          summary: storedSummary,
        },
      })
      .returning({ id: outboxCommandsTable.id });

    const stream = await openStream(discord.key);

    await expect(stream.next()).resolves.toMatchObject({
      commandId: stored.id,
      kind: "open_ticket",
      summary: { ...storedSummary, urgencyReason: "" },
    });
    stream.close();
  });

  it("backs off a retryable failure", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "telegram" as const };

    const commandId = await enqueueOutboxCommand(
      db,
      target,
      sendMessage("one")
    );

    const client = clientFor(telegram.key);
    const stream = await openStream(telegram.key);

    await expect(stream.next()).resolves.toMatchObject({ commandId });
    await client.outbox.ack({
      commandId,
      outcome: { ok: false, retryable: true, error: "429 Too Many Requests" },
    });

    const row = await commandRow(commandId);
    expect(row).toMatchObject({
      status: "pending",
      attempts: 1,
      lastError: "429 Too Many Requests",
    });
    expect(row.availableAt.getTime()).toBeGreaterThan(Date.now());

    await db
      .update(outboxCommandsTable)
      .set({ availableAt: new Date() })
      .where(eq(outboxCommandsTable.id, commandId));
    outboxRelay.notify(target);

    await expect(stream.next()).resolves.toMatchObject({ commandId });
    stream.close();
  });

  it("fails a command after its last attempt and logs an event", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "telegram" as const };

    const commandId = await enqueueOutboxCommand(
      db,
      target,
      sendMessage("one")
    );

    await db
      .update(outboxCommandsTable)
      .set({ attempts: MAX_DELIVERY_ATTEMPTS - 1 })
      .where(eq(outboxCommandsTable.id, commandId));
    const client = clientFor(telegram.key);
    const stream = await openStream(telegram.key);

    await expect(stream.next()).resolves.toMatchObject({ commandId });
    await client.outbox.ack({
      commandId,
      outcome: { ok: false, retryable: true, error: "429 Too Many Requests" },
    });

    await expect(commandRow(commandId)).resolves.toMatchObject({
      status: "failed",
      attempts: MAX_DELIVERY_ATTEMPTS,
    });
    await expect(
      db.select().from(eventsTable).where(eq(eventsTable.subjectId, commandId))
    ).resolves.toMatchObject([{ type: "outbox_command.failed" }]);
    stream.close();
  });

  it("fails a command at once when the failure isn't retryable", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "telegram" as const };
    const blocked = await enqueueOutboxCommand(db, target, sendMessage("one"));
    const next = await enqueueOutboxCommand(db, target, sendMessage("two"));
    const client = clientFor(telegram.key);
    const stream = await openStream(telegram.key);

    await expect(stream.next()).resolves.toMatchObject({ commandId: blocked });
    await client.outbox.ack({
      commandId: blocked,
      outcome: { ok: false, retryable: false, error: "bot was blocked" },
    });

    await expect(commandRow(blocked)).resolves.toMatchObject({
      status: "failed",
      attempts: 1,
    });
    await expect(stream.next()).resolves.toMatchObject({ commandId: next });
    stream.close();
  });

  it("sends a reply longer than Telegram's limit as several commands, in order", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "telegram" as const };
    const paragraphs = ["a", "b", "c"].map((letter) => letter.repeat(3000));

    const parts = await enqueueOutboxCommands(db, target, [
      sendMessage(paragraphs.join("\n\n")),
    ]);

    expect(parts).toHaveLength(3);

    const client = clientFor(telegram.key);
    const stream = await openStream(telegram.key);

    const receiveAndAck = async (part: number) => {
      const commandId = parts[part];

      await expect(stream.next()).resolves.toStrictEqual({
        commandId,
        kind: "send_message",
        chatId: "chat-1",
        text: paragraphs[part],
      });
      await client.outbox.ack({ commandId, outcome: { ok: true } });
    };

    await receiveAndAck(0);
    await receiveAndAck(1);
    await receiveAndAck(2);

    stream.close();
  });

  it("retries only the part that failed, so the Customer doesn't get a part twice", async () => {
    const { business, telegram } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const target = { businessId: business.id, channel: "telegram" as const };

    const [first, second] = await enqueueOutboxCommands(db, target, [
      sendMessage(`${"a".repeat(3000)}\n\n${"b".repeat(3000)}`),
    ]);

    const client = clientFor(telegram.key);
    const stream = await openStream(telegram.key);

    await expect(stream.next()).resolves.toMatchObject({ commandId: first });
    await client.outbox.ack({ commandId: first, outcome: { ok: true } });
    await expect(stream.next()).resolves.toMatchObject({ commandId: second });
    await client.outbox.ack({
      commandId: second,
      outcome: { ok: false, retryable: true, error: "502 Bad Gateway" },
    });

    await db
      .update(outboxCommandsTable)
      .set({ availableAt: new Date() })
      .where(eq(outboxCommandsTable.id, second));
    outboxRelay.notify(target);

    await expect(stream.next()).resolves.toMatchObject({ commandId: second });
    await expect(commandRow(first)).resolves.toMatchObject({
      status: "sent",
      attempts: 1,
    });
    stream.close();
  });
});
