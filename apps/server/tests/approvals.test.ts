import { ORPCError } from "@orpc/client";
import {
  approvalsTable,
  channelRefsTable,
  conversationsTable,
  customersTable,
  eventsTable,
  messagesTable,
  operatorsTable,
  outboxCommandsTable,
  ticketsTable,
  toolCallsTable,
} from "@tuntas/db";
import type { BusinessId, TicketId } from "@tuntas/db";
import { and, eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { runConversation } from "../src/modules/agent-runs/service.ts";
import { createBusinessWithConnections } from "../src/modules/channel-connections/service.ts";
import { registerTool } from "../src/modules/tools/service.ts";
import type { NewTool } from "../src/modules/tools/service.ts";
import { ESCALATION, modelCallingToolThen, REPLY } from "./fake-model.ts";
import { createHarness, createTicketInThread } from "./harness.ts";
import { startStubToolServer } from "./stub-tool-server.ts";

initLogger({ silent: true, drain: () => {} });

const orpcErrorSchema = z.instanceof(ORPCError);

const { db, outboxRelay, tools, clientFor, close } = createHarness();

const settings = {
  quietMs: 0,
  runTimeoutMs: 5000,
  retryDelaysMs: [3_600_000, 3_600_000],
};

const ayu = { externalId: "discord-ayu", displayName: "Ayu" };
const budi = { externalId: "discord-budi", displayName: "Budi" };

const REFUND_INPUT = { orderNumber: "RR-20431" };

const refundTool = (endpoint: string): NewTool => ({
  name: "refund_order",
  description: "Refunds a paid order to the Customer's payment method",
  inputSchema: {
    type: "object",
    properties: { orderNumber: { type: "string" } },
    required: ["orderNumber"],
  },
  endpoint,
  riskLevel: "needs_approval",
  requiresVerifiedIdentity: false,
  secretHeaders: [],
});

const seedConversation = async (businessId: BusinessId) => {
  const [customer] = await db
    .insert(customersTable)
    .values({
      businessId,
      channel: "telegram",
      externalUserId: crypto.randomUUID(),
      displayName: "Rina",
    })
    .returning();

  const [conversation] = await db
    .insert(conversationsTable)
    .values({
      businessId,
      customerId: customer.id,
      channel: "telegram",
      externalChatId: `chat-${crypto.randomUUID()}`,
    })
    .returning();

  await db.insert(messagesTable).values({
    businessId,
    conversationId: conversation.id,
    author: "customer",
    body: "Blender saya rusak, tolong refund pesanan RR-20431.",
    createdAt: new Date(Date.now() - 10_000),
  });

  return conversation;
};

const runRefundProposal = async (
  endpoint: string,
  decision: typeof ESCALATION | typeof REPLY = ESCALATION
) => {
  const { business, discord } = await createBusinessWithConnections(
    db,
    "Rumah Rapi"
  );

  const conversation = await seedConversation(business.id);

  const registered = await registerTool(
    db,
    tools,
    business.id,
    refundTool(endpoint)
  );

  registered.unwrap();

  const outcome = await runConversation(
    {
      db,
      model: modelCallingToolThen("refund_order", REFUND_INPUT, decision),
      outboxRelay,
      tools,
      settings,
    },
    conversation.id,
    new AbortController().signal
  );

  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.conversationId, conversation.id));

  const threadId = `thread-${crypto.randomUUID()}`;

  if (ticket !== undefined) {
    await db.insert(channelRefsTable).values({
      entityType: "ticket",
      entityId: ticket.id,
      channel: "discord",
      externalId: threadId,
    });
  }

  return {
    business,
    conversation,
    outcome,
    ticket,
    threadId,
    client: clientFor(discord.key),
  };
};

const approvalOf = async (ticketId: TicketId) => {
  const [approval] = await db
    .select()
    .from(approvalsTable)
    .where(eq(approvalsTable.ticketId, ticketId));

  return approval;
};

const eventsOn = async (ticketId: TicketId) =>
  await db
    .select({ type: eventsTable.type, data: eventsTable.data })
    .from(eventsTable)
    .where(eq(eventsTable.subjectId, ticketId))
    .orderBy(eventsTable.occurredAt);

const operatorIdOf = async (businessId: BusinessId, externalId: string) => {
  const [operator] = await db
    .select({ id: operatorsTable.id })
    .from(operatorsTable)
    .where(
      and(
        eq(operatorsTable.businessId, businessId),
        eq(operatorsTable.externalUserId, externalId)
      )
    );

  return operator?.id;
};

const discordCommandsOf = async (businessId: BusinessId) => {
  const rows = await db
    .select({
      kind: outboxCommandsTable.kind,
      payload: outboxCommandsTable.payload,
    })
    .from(outboxCommandsTable)
    .where(
      and(
        eq(outboxCommandsTable.businessId, businessId),
        eq(outboxCommandsTable.channel, "discord")
      )
    )
    .orderBy(outboxCommandsTable.createdAt);

  return rows.map(({ kind, payload }) => ({ kind, ...payload }));
};

const proposeRefund = async (endpoint: string) => {
  const proposed = await runRefundProposal(endpoint);

  if (proposed.ticket === undefined) {
    throw new Error("The run opened no Ticket");
  }

  return { ...proposed, ticket: proposed.ticket };
};

describe("approvals", () => {
  afterAll(async () => {
    await close();
  });

  it("opens an Approval instead of calling a needs-approval tool", async () => {
    await using stub = await startStubToolServer({ status: 200, body: "{}" });

    const { business, outcome, ticket } = await proposeRefund(
      stub.url("/refund")
    );

    const approval = await approvalOf(ticket.id);

    expect({ outcome, requests: stub.received.length, approval }).toMatchObject(
      {
        outcome: "escalated",
        requests: 0,
        approval: {
          toolName: "refund_order",
          input: REFUND_INPUT,
          status: "pending",
          decidedBy: null,
          callOutcome: null,
        },
      }
    );
    await expect(
      db
        .select()
        .from(toolCallsTable)
        .where(eq(toolCallsTable.businessId, business.id))
    ).resolves.toStrictEqual([]);
    await expect(discordCommandsOf(business.id)).resolves.toMatchObject([
      {
        kind: "open_ticket",
        proposedAction: { tool: "refund_order", input: REFUND_INPUT },
        summary: { escalationReason: ESCALATION.handoff.escalationReason },
      },
    ]);
    await expect(eventsOn(ticket.id)).resolves.toContainEqual({
      type: "approval.requested",
      data: { approvalId: approval?.id, tool: "refund_order" },
    });
  });

  it("makes an approved call exactly once, even when the Owner presses twice", async () => {
    await using stub = await startStubToolServer({
      status: 200,
      body: JSON.stringify({ refunded: true }),
    });

    const { business, ticket, threadId, client } = await proposeRefund(
      stub.url("/refund")
    );

    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    const approve = async () =>
      await client.operatorChannel.decideApproval({
        threadId,
        operator: ayu,
        decision: "approve",
      });

    const presses = await Promise.allSettled([approve(), approve()]);

    expect({
      fulfilled: presses.flatMap((press) =>
        press.status === "fulfilled" ? [press.value] : []
      ),
      refused: presses.flatMap((press) =>
        press.status === "rejected" ? [orpcErrorSchema.parse(press.reason)] : []
      ),
    }).toMatchObject({
      fulfilled: [
        {
          ticketNumber: "TCK-1001",
          status: "approved",
          tool: "refund_order",
          callOutcome: "succeeded",
        },
      ],
      refused: [
        {
          code: "APPROVAL_ALREADY_DECIDED",
          data: { status: "approved", deciderName: "Ayu" },
        },
      ],
    });

    const approval = await approvalOf(ticket.id);
    const ayuId = await operatorIdOf(business.id, ayu.externalId);

    expect({
      requests: stub.received.map((request) => ({
        body: request.body,
        idempotencyKey: request.headers.get("idempotency-key"),
      })),
      approval,
    }).toMatchObject({
      requests: [
        { body: JSON.stringify(REFUND_INPUT), idempotencyKey: approval?.id },
      ],
      approval: {
        status: "approved",
        decidedBy: ayuId,
        callOutcome: "succeeded",
        callHttpStatus: 200,
        callResult: JSON.stringify({ refunded: true }),
      },
    });
    await expect(eventsOn(ticket.id)).resolves.toContainEqual({
      type: "approval.approved",
      data: {
        approvalId: approval?.id,
        operatorId: ayuId,
        tool: "refund_order",
        callOutcome: "succeeded",
      },
    });
    await expect(discordCommandsOf(business.id)).resolves.toMatchObject([
      { kind: "open_ticket" },
      { kind: "update_ticket", ownerName: "Ayu", approvalPending: true },
      {
        kind: "post_to_ticket",
        author: "system",
        text: 'Ayu approved refund_order. The call succeeded: {"refunded":true}\nTell the customer the result.',
      },
      { kind: "update_ticket", ownerName: "Ayu", approvalPending: false },
    ]);
  });

  it("never makes a rejected call", async () => {
    await using stub = await startStubToolServer({ status: 200, body: "{}" });

    const { business, ticket, threadId, client } = await proposeRefund(
      stub.url("/refund")
    );

    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.decideApproval({
        threadId,
        operator: ayu,
        decision: "reject",
      })
    ).resolves.toStrictEqual({
      ticketNumber: "TCK-1001",
      status: "rejected",
      tool: "refund_order",
    });
    await expect(
      client.operatorChannel.decideApproval({
        threadId,
        operator: ayu,
        decision: "approve",
      })
    ).rejects.toMatchObject({
      code: "APPROVAL_ALREADY_DECIDED",
      data: { status: "rejected", deciderName: "Ayu" },
    });

    const approval = await approvalOf(ticket.id);
    const ayuId = await operatorIdOf(business.id, ayu.externalId);

    expect({ requests: stub.received.length, approval }).toMatchObject({
      requests: 0,
      approval: { status: "rejected", decidedBy: ayuId, callOutcome: null },
    });
    await expect(eventsOn(ticket.id)).resolves.toContainEqual({
      type: "approval.rejected",
      data: {
        approvalId: approval?.id,
        operatorId: ayuId,
        tool: "refund_order",
        callOutcome: null,
      },
    });
  });

  it("lets only the Ticket's Owner decide", async () => {
    await using stub = await startStubToolServer({ status: 200, body: "{}" });

    const { ticket, threadId, client } = await proposeRefund(
      stub.url("/refund")
    );

    await expect(
      client.operatorChannel.decideApproval({
        threadId,
        operator: ayu,
        decision: "approve",
      })
    ).rejects.toMatchObject({
      code: "TICKET_NOT_IN_PROGRESS",
      data: { status: "open" },
    });

    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.decideApproval({
        threadId,
        operator: budi,
        decision: "approve",
      })
    ).rejects.toMatchObject({
      code: "TICKET_OWNED_BY_ANOTHER_OPERATOR",
      data: { ownerName: "Ayu" },
    });

    expect(stub.received).toHaveLength(0);
    await expect(approvalOf(ticket.id)).resolves.toMatchObject({
      status: "pending",
    });
  });

  it("answers APPROVAL_NOT_FOUND on a Ticket without a proposed action", async () => {
    const { business, discord } = await createBusinessWithConnections(
      db,
      "Toko Contoh"
    );

    const { threadId } = await createTicketInThread(db, business.id);
    const client = clientFor(discord.key);

    await client.operatorChannel.claimTicket({ threadId, operator: ayu });

    await expect(
      client.operatorChannel.decideApproval({
        threadId,
        operator: ayu,
        decision: "approve",
      })
    ).rejects.toMatchObject({
      code: "APPROVAL_NOT_FOUND",
      data: { ticketNumber: "TCK-1001" },
    });
  });

  it("tries the run again when the AI proposes an action and then replies", async () => {
    await using stub = await startStubToolServer({ status: 200, body: "{}" });

    const { outcome, ticket } = await runRefundProposal(
      stub.url("/refund"),
      REPLY
    );

    expect({ outcome, ticket, requests: stub.received.length }).toStrictEqual({
      outcome: "retrying",
      ticket: undefined,
      requests: 0,
    });
  });
});
