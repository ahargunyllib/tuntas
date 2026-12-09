import type { OutboxCommand } from "@tuntas/contracts";
import { initLogger } from "evlog";
import { describe, expect, it, vi } from "vite-plus/test";

import { runOutbox } from "../src/outbox.ts";
import { DiscordRequestFailed } from "../src/queue-channel.ts";
import {
  ASSIGN_SELECT_ID,
  CLAIM_BUTTON_ID,
  URGENCY_SELECT_ID,
} from "../src/render.ts";
import { createFakeQueueChannel } from "./fake-queue-channel.ts";
import { CONNECTION_KEY, createFakeServer } from "./fake-server.ts";
import { openTicket } from "./fixtures.ts";

initLogger({ silent: true });

const RETRY_DELAY = { baseMs: 1, maxMs: 5 };

interface DeliveryOptions {
  refusedStreams?: number;
  keepsStreamOpen?: boolean;
  discord?: ReturnType<typeof createFakeQueueChannel>;
}

const deliverAll = async (
  commands: OutboxCommand[],
  {
    refusedStreams = 0,
    keepsStreamOpen = false,
    discord = createFakeQueueChannel(),
  }: DeliveryOptions = {}
) => {
  const server = createFakeServer({
    commands,
    refusedStreams,
    keepsStreamOpen,
    timeline: discord.timeline,
  });

  const shutdown = new AbortController();

  const running = runOutbox({
    server: server.client,
    queue: discord.queue,
    signal: shutdown.signal,
    retryDelay: RETRY_DELAY,
  });

  await vi.waitFor(() => {
    expect(server.acks).toHaveLength(commands.length);
  });
  shutdown.abort();
  await running;

  return { server, discord };
};

describe(runOutbox, () => {
  it("opens a ticket thread with its handoff summary and a Claim button, and acks with the thread ID", async () => {
    const { server, discord } = await deliverAll([openTicket("cmd_open")]);

    const [[threadId, thread]] = [...discord.threads];
    expect(server.acks).toStrictEqual([
      { commandId: "cmd_open", outcome: { ok: true, externalId: threadId } },
    ]);
    expect(thread?.card).toStrictEqual({
      threadName: "TCK-1042 · Budi",
      message: {
        content: "**TCK-1042** · Open · Unclaimed",
        components: [
          {
            type: 1,
            components: [
              { type: 2, custom_id: CLAIM_BUTTON_ID, style: 3, label: "Claim" },
            ],
          },
          {
            type: 1,
            components: [
              {
                type: 3,
                custom_id: URGENCY_SELECT_ID,
                placeholder: "Change urgency",
                options: [
                  { label: "Low", value: "low" },
                  { label: "Normal", value: "normal" },
                  { label: "High", value: "high" },
                ],
              },
            ],
          },
          {
            type: 1,
            components: [
              {
                type: 5,
                custom_id: ASSIGN_SELECT_ID,
                placeholder: "Assign to…",
              },
            ],
          },
        ],
        embeds: [
          {
            title: "TCK-1042 · Budi",
            description: "A refund for order 7781, which arrived damaged.",
            color: 0xed_42_45,
            fields: [
              { name: "Urgency", value: "High", inline: true },
              {
                name: "Why this urgency",
                value: "The customer can't use what they paid for.",
              },
              {
                name: "What the AI checked",
                value: "• Order 7781 was delivered yesterday (orders)",
              },
              {
                name: "Why it escalated",
                value: "Refunds above the limit need a person.",
              },
              {
                name: "Suggested next steps",
                value: "1. Ask for a photo\n2. Approve the refund",
              },
            ],
          },
        ],
      },
    });
  });

  it("posts customer messages in the ticket thread and shows the new status and owner", async () => {
    const opened = await deliverAll([openTicket("cmd_open")]);
    const [threadId = ""] = opened.discord.threads.keys();

    const { server } = await deliverAll(
      [
        {
          commandId: "cmd_post",
          kind: "post_to_ticket",
          threadId,
          author: "customer",
          authorName: "Budi",
          text: "Here is the photo.",
        },
        {
          commandId: "cmd_update",
          kind: "update_ticket",
          threadId,
          ticketNumber: "TCK-1042",
          status: "in_progress",
          ownerName: "Ayu",
          approvalPending: false,
        },
      ],
      { discord: opened.discord }
    );

    const thread = opened.discord.threads.get(threadId);
    expect(thread?.posts).toStrictEqual([
      {
        embeds: [
          {
            author: { name: "Budi · Customer" },
            description: "Here is the photo.",
            color: 0x58_65_f2,
          },
        ],
      },
    ]);
    expect(thread?.current).toMatchObject({
      content: "**TCK-1042** · In progress · Owner: Ayu",
      components: [
        {
          components: [
            { label: "Release" },
            { label: "Wait on customer" },
            { label: "Resolve" },
          ],
        },
        { components: [{ custom_id: URGENCY_SELECT_ID }] },
        { components: [{ custom_id: ASSIGN_SELECT_ID }] },
      ],
    });
    expect(server.acks.map(({ outcome }) => outcome)).toStrictEqual([
      { ok: true },
      { ok: true },
    ]);
  });

  it("shows an Operator's urgency change on the card in place of the AI's reason", async () => {
    const opened = await deliverAll([
      openTicket("cmd_open", { previousTicketNumber: "TCK-1007" }),
    ]);

    const [threadId = ""] = opened.discord.threads.keys();

    const { server } = await deliverAll(
      [
        {
          commandId: "cmd_urgency",
          kind: "change_ticket_urgency",
          threadId,
          urgency: "low",
          changedBy: "Ayu",
        },
      ],
      { discord: opened.discord }
    );

    const [embed] = opened.discord.threads.get(threadId)?.card.message
      .embeds ?? [undefined];

    expect({
      color: embed?.color,
      fields: embed?.fields?.slice(0, 4),
    }).toStrictEqual({
      color: 0x57_f2_87,
      fields: [
        { name: "Urgency", value: "Low", inline: true },
        { name: "Previous ticket", value: "TCK-1007", inline: true },
        { name: "Why this urgency", value: "Set by Ayu" },
        {
          name: "What the AI checked",
          value: "• Order 7781 was delivered yesterday (orders)",
        },
      ],
    });
    expect(server.acks.map(({ outcome }) => outcome)).toStrictEqual([
      { ok: true },
    ]);
  });

  it("posts a reminder about an unclaimed Ticket in the queue channel, outside its thread", async () => {
    const opened = await deliverAll([openTicket("cmd_open")]);
    const [threadId = ""] = opened.discord.threads.keys();

    await deliverAll(
      [
        {
          commandId: "cmd_remind",
          kind: "remind_unclaimed_ticket",
          threadId,
          ticketNumber: "TCK-1042",
          waitedMinutes: 30,
        },
      ],
      { discord: opened.discord }
    );

    expect({
      queue: opened.discord.queuePosts,
      thread: opened.discord.threads.get(threadId)?.posts,
    }).toStrictEqual({
      queue: [
        {
          content: `**TCK-1042** has waited 30 minutes without an owner: <#${threadId}>`,
        },
      ],
      thread: [],
    });
  });

  it("acks each command before it handles the next", async () => {
    const { server } = await deliverAll([
      openTicket("cmd_first"),
      openTicket("cmd_second", { ticketNumber: "TCK-1043" }),
    ]);

    expect(
      server.timeline.filter((entry) => !entry.startsWith("sent"))
    ).toStrictEqual([
      "opened 1300000000000000000",
      "acked cmd_first",
      "opened 1300000000000000001",
      "acked cmd_second",
    ]);
  });

  it("reports a Discord outage as a retryable failure", async () => {
    const discord = createFakeQueueChannel();
    discord.failWith(
      new DiscordRequestFailed({
        retryable: true,
        message: "Discord 503: Service Unavailable",
      })
    );
    const { server } = await deliverAll([openTicket("cmd_open")], { discord });

    expect(server.acks).toStrictEqual([
      {
        commandId: "cmd_open",
        outcome: {
          ok: false,
          retryable: true,
          error: "Discord 503: Service Unavailable",
        },
      },
    ]);
  });

  it("refuses to send a customer message, which belongs to a customer channel", async () => {
    const { server } = await deliverAll([
      {
        commandId: "cmd_send",
        kind: "send_message",
        chatId: "chat_1",
        text: "Hello",
      },
    ]);

    expect(server.acks).toStrictEqual([
      {
        commandId: "cmd_send",
        outcome: {
          ok: false,
          retryable: false,
          error: "send_message belongs to a customer channel",
        },
      },
    ]);
  });

  it("reconnects until the server accepts the stream", async () => {
    const { server } = await deliverAll([openTicket("cmd_open")], {
      refusedStreams: 2,
    });

    expect(server.streamsOpened()).toBe(3);
    expect(server.acks).toHaveLength(1);
  });

  it("stops on shutdown even when the server keeps the stream open", async () => {
    const { server } = await deliverAll([openTicket("cmd_open")], {
      keepsStreamOpen: true,
    });

    expect(server.streamsOpened()).toBe(1);
  });

  it("stops without retrying when the server refuses its connection key", async () => {
    const server = createFakeServer({ connectionRefused: true });
    const shutdown = new AbortController();

    await runOutbox({
      server: server.client,
      queue: createFakeQueueChannel().queue,
      signal: shutdown.signal,
      retryDelay: RETRY_DELAY,
    });

    expect(server.streamsOpened()).toBe(1);
  });

  it("authenticates with its channel connection key", async () => {
    const { server } = await deliverAll([openTicket("cmd_open")]);

    expect(new Set(server.authorizations)).toStrictEqual(
      new Set([`Bearer ${CONNECTION_KEY}`])
    );
  });
});
