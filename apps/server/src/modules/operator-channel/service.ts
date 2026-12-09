import type {
  ApprovalDecision,
  OperatorMove,
  TicketUrgency,
} from "@tuntas/contracts";
import {
  channelRefsTable,
  conversationsTable,
  eventsTable,
  internalNotesTable,
  messagesTable,
  operatorsTable,
  ticketsTable,
} from "@tuntas/db";
import type {
  ApprovalId,
  SelectApproval,
  BusinessId,
  DB,
  InternalNoteId,
  MessageId,
  OPERATOR_CHANNELS,
  OperatorId,
  TicketId,
} from "@tuntas/db";
import { Result } from "better-result";
import { and, eq, sql } from "drizzle-orm";

import type { Transaction } from "../../shared/database.ts";
import { formatTicketNumber } from "../../shared/ticket-number.ts";
import {
  hasPendingApproval,
  lockApprovalOfTicket,
  recordApprovalDecision,
} from "../approvals/repository.ts";
import type { OutboxTarget } from "../outbox/relay.ts";
import {
  enqueueOutboxCommand,
  enqueueOutboxCommands,
} from "../outbox/service.ts";
import { MAX_HANDOFF_RESULT_CHARACTERS, cutText } from "../tools/policy.ts";
import { callApprovedTool, findRunnableTool } from "../tools/service.ts";
import type { ApprovedCallResult, ToolAccess } from "../tools/service.ts";
import {
  ApprovalAlreadyDecided,
  ApprovalNotFound,
  TicketAlreadyClaimed,
  TicketNotClaimable,
  TicketNotFound,
  TicketNotInProgress,
  TicketNotInQueue,
  TicketOwnedByAnotherOperator,
} from "./errors.ts";

export interface OperatorConnection {
  businessId: BusinessId;
  channel: (typeof OPERATOR_CHANNELS)[number];
}

export interface ChannelOperator {
  externalId: string;
  displayName: string;
}

const ticketNotFound = () =>
  Result.err(
    new TicketNotFound({ message: "No open ticket belongs to this thread" })
  );

const findTicketByThread = async (
  tx: Transaction,
  connection: OperatorConnection,
  threadId: string
) => {
  const [ticket] = await tx
    .select({
      id: ticketsTable.id,
      number: ticketsTable.number,
      status: ticketsTable.status,
      urgency: ticketsTable.urgency,
      ownerId: ticketsTable.ownerId,
      conversationId: ticketsTable.conversationId,
    })
    .from(ticketsTable)
    .innerJoin(
      channelRefsTable,
      and(
        eq(channelRefsTable.entityType, "ticket"),
        eq(channelRefsTable.entityId, ticketsTable.id),
        eq(channelRefsTable.channel, connection.channel)
      )
    )
    .where(
      and(
        eq(channelRefsTable.externalId, threadId),
        eq(ticketsTable.businessId, connection.businessId)
      )
    )
    .for("update", { of: ticketsTable })
    .limit(1);

  return ticket;
};

const findOperator = async (
  tx: Transaction,
  connection: OperatorConnection,
  externalId: string
) => {
  const [operator] = await tx
    .select({ id: operatorsTable.id, displayName: operatorsTable.displayName })
    .from(operatorsTable)
    .where(
      and(
        eq(operatorsTable.businessId, connection.businessId),
        eq(operatorsTable.channel, connection.channel),
        eq(operatorsTable.externalUserId, externalId)
      )
    )
    .limit(1);

  return operator;
};

const registerOperator = async (
  tx: Transaction,
  connection: OperatorConnection,
  operator: ChannelOperator
) => {
  const [registered] = await tx
    .insert(operatorsTable)
    .values({
      businessId: connection.businessId,
      channel: connection.channel,
      externalUserId: operator.externalId,
      displayName: operator.displayName,
    })
    .onConflictDoUpdate({
      target: [
        operatorsTable.businessId,
        operatorsTable.channel,
        operatorsTable.externalUserId,
      ],
      set: { displayName: operator.displayName },
    })
    .returning({ id: operatorsTable.id });

  return registered.id;
};

const ownerNameOf = async (tx: Transaction, ownerId: OperatorId) => {
  const [owner] = await tx
    .select({ displayName: operatorsTable.displayName })
    .from(operatorsTable)
    .where(eq(operatorsTable.id, ownerId))
    .limit(1);

  return owner.displayName;
};

export type ClaimedTicket =
  | {
      status: "claimed";
      ticketId: TicketId;
      ticketNumber: string;
      operatorId: OperatorId;
    }
  | { status: "already_owner"; ticketId: TicketId; ticketNumber: string };

export const claimTicket = async (
  db: DB,
  connection: OperatorConnection,
  threadId: string,
  operator: ChannelOperator
): Promise<
  Result<
    ClaimedTicket,
    TicketNotFound | TicketAlreadyClaimed | TicketNotClaimable
  >
> =>
  await db.transaction(async (tx) => {
    const ticket = await findTicketByThread(tx, connection, threadId);

    if (ticket === undefined) {
      return ticketNotFound();
    }

    const ticketNumber = formatTicketNumber(ticket.number);

    if (
      ticket.status !== "open" &&
      (ticket.status === "closed" || ticket.ownerId === null)
    ) {
      return Result.err(
        new TicketNotClaimable({
          ticketNumber,
          status: ticket.status,
          message: `A ${ticket.status} ticket can't be claimed`,
        })
      );
    }

    if (ticket.ownerId !== null) {
      const current = await findOperator(tx, connection, operator.externalId);

      if (current?.id === ticket.ownerId) {
        return Result.ok({
          status: "already_owner" as const,
          ticketId: ticket.id,
          ticketNumber,
        });
      }

      return Result.err(
        new TicketAlreadyClaimed({
          ticketNumber,
          ownerName: await ownerNameOf(tx, ticket.ownerId),
          message: "Another operator owns this ticket",
        })
      );
    }

    const operatorId = await registerOperator(tx, connection, operator);

    await tx
      .update(ticketsTable)
      .set({
        ownerId: operatorId,
        status: "in_progress",
        claimedAt: sql`now()`,
      })
      .where(eq(ticketsTable.id, ticket.id));
    await tx.insert(eventsTable).values({
      businessId: connection.businessId,
      type: "ticket.claimed",
      subjectId: ticket.id,
      data: { operatorId },
    });
    await enqueueOutboxCommand(tx, connection, {
      kind: "update_ticket",
      ticketId: ticket.id,
      ticketNumber,
      status: "in_progress",
      ownerName: operator.displayName,
      approvalPending: await hasPendingApproval(tx, ticket.id),
    });

    return Result.ok({
      status: "claimed" as const,
      ticketId: ticket.id,
      ticketNumber,
      operatorId,
    });
  });

const movedTicket = (move: OperatorMove) => {
  switch (move) {
    case "release": {
      return {
        event: "ticket.released",
        changes: {
          status: "open",
          ownerId: null,
          claimedAt: null,
          queuedAt: sql`now()`,
          unclaimedReminderAt: null,
        },
      } as const;
    }

    case "wait_on_customer": {
      return {
        event: "ticket.waiting_on_customer",
        changes: {
          status: "waiting_on_customer",
          waitingOnCustomerAt: sql`now()`,
        },
      } as const;
    }

    case "resolve": {
      return {
        event: "ticket.resolved",
        changes: { status: "resolved", resolvedAt: sql`now()` },
      } as const;
    }

    default: {
      throw new Error("Unknown operator move", {
        cause: move satisfies never,
      });
    }
  }
};

export interface MovedTicket {
  ticketId: TicketId;
  ticketNumber: string;
  status: ReturnType<typeof movedTicket>["changes"]["status"];
  operatorId: OperatorId;
}

export const moveTicket = async (
  db: DB,
  connection: OperatorConnection,
  threadId: string,
  operator: ChannelOperator,
  move: OperatorMove
): Promise<
  Result<
    MovedTicket,
    TicketNotFound | TicketNotInProgress | TicketOwnedByAnotherOperator
  >
> =>
  await db.transaction(async (tx) => {
    const ticket = await findTicketByThread(tx, connection, threadId);

    if (ticket === undefined) {
      return ticketNotFound();
    }

    const ticketNumber = formatTicketNumber(ticket.number);

    if (ticket.status !== "in_progress") {
      return Result.err(
        new TicketNotInProgress({
          ticketNumber,
          status: ticket.status,
          message: `Only an In progress ticket moves, and this one is ${ticket.status}`,
        })
      );
    }

    if (ticket.ownerId === null) {
      throw new Error(`In progress ticket ${ticket.id} has no owner`);
    }

    const mover = await findOperator(tx, connection, operator.externalId);

    if (mover?.id !== ticket.ownerId) {
      return Result.err(
        new TicketOwnedByAnotherOperator({
          ticketNumber,
          ownerName: await ownerNameOf(tx, ticket.ownerId),
          message: "Only the ticket's owner moves it",
        })
      );
    }

    const { event, changes } = movedTicket(move);

    await tx
      .update(ticketsTable)
      .set(changes)
      .where(eq(ticketsTable.id, ticket.id));
    await tx.insert(eventsTable).values({
      businessId: connection.businessId,
      type: event,
      subjectId: ticket.id,
      data: { operatorId: mover.id },
    });
    await enqueueOutboxCommand(tx, connection, {
      kind: "update_ticket",
      ticketId: ticket.id,
      ticketNumber,
      status: changes.status,
      ownerName: changes.status === "open" ? null : mover.displayName,
      approvalPending: await hasPendingApproval(tx, ticket.id),
    });

    return Result.ok({
      ticketId: ticket.id,
      ticketNumber,
      status: changes.status,
      operatorId: mover.id,
    });
  });

const notInQueue = (
  ticketNumber: string,
  status: Exclude<LockedThreadTicket["status"], "open" | "in_progress">,
  change: string
) =>
  Result.err(
    new TicketNotInQueue({
      ticketNumber,
      status,
      message: `Only a ticket in the queue ${change}, and this one is ${status}`,
    })
  );

export type AssignedTicket =
  | {
      changed: true;
      ticketId: TicketId;
      ticketNumber: string;
      ownerName: string;
      operatorId: OperatorId;
      assigneeId: OperatorId;
    }
  | {
      changed: false;
      ticketId: TicketId;
      ticketNumber: string;
      ownerName: string;
    };

export const assignTicket = async (
  db: DB,
  connection: OperatorConnection,
  threadId: string,
  operator: ChannelOperator,
  assignee: ChannelOperator
): Promise<
  Result<
    AssignedTicket,
    TicketNotFound | TicketNotInQueue | TicketOwnedByAnotherOperator
  >
> =>
  await db.transaction(async (tx) => {
    const ticket = await findTicketByThread(tx, connection, threadId);

    if (ticket === undefined) {
      return ticketNotFound();
    }

    const ticketNumber = formatTicketNumber(ticket.number);

    if (ticket.status !== "open" && ticket.status !== "in_progress") {
      return notInQueue(ticketNumber, ticket.status, "is assigned");
    }

    if (ticket.ownerId !== null) {
      const current = await findOperator(tx, connection, operator.externalId);

      if (current?.id !== ticket.ownerId) {
        return Result.err(
          new TicketOwnedByAnotherOperator({
            ticketNumber,
            ownerName: await ownerNameOf(tx, ticket.ownerId),
            message: "Only the ticket's owner hands it to someone else",
          })
        );
      }
    }

    const assigneeId = await registerOperator(tx, connection, assignee);

    if (assigneeId === ticket.ownerId) {
      return Result.ok({
        changed: false as const,
        ticketId: ticket.id,
        ticketNumber,
        ownerName: assignee.displayName,
      });
    }

    const operatorId = await registerOperator(tx, connection, operator);

    await tx
      .update(ticketsTable)
      .set(
        ticket.status === "open"
          ? {
              ownerId: assigneeId,
              status: "in_progress",
              claimedAt: sql`now()`,
            }
          : { ownerId: assigneeId }
      )
      .where(eq(ticketsTable.id, ticket.id));
    await tx.insert(eventsTable).values({
      businessId: connection.businessId,
      type: "ticket.assigned",
      subjectId: ticket.id,
      data: { operatorId, assigneeId, from: ticket.status },
    });
    await enqueueOutboxCommands(tx, connection, [
      {
        kind: "update_ticket",
        ticketId: ticket.id,
        ticketNumber,
        status: "in_progress",
        ownerName: assignee.displayName,
        approvalPending: await hasPendingApproval(tx, ticket.id),
      },
      {
        kind: "post_to_ticket",
        ticketId: ticket.id,
        author: "system",
        authorName: "Tuntas",
        text: `${operator.displayName} assigned ${ticketNumber} to ${assignee.displayName}.`,
      },
    ]);

    return Result.ok({
      changed: true as const,
      ticketId: ticket.id,
      ticketNumber,
      ownerName: assignee.displayName,
      operatorId,
      assigneeId,
    });
  });

const URGENCY_LABELS: Record<TicketUrgency, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
};

export type ChangedUrgency =
  | {
      changed: true;
      ticketId: TicketId;
      ticketNumber: string;
      urgency: TicketUrgency;
      operatorId: OperatorId;
    }
  | {
      changed: false;
      ticketId: TicketId;
      ticketNumber: string;
      urgency: TicketUrgency;
    };

export const changeTicketUrgency = async (
  db: DB,
  connection: OperatorConnection,
  threadId: string,
  operator: ChannelOperator,
  urgency: TicketUrgency
): Promise<Result<ChangedUrgency, TicketNotFound | TicketNotInQueue>> =>
  await db.transaction(async (tx) => {
    const ticket = await findTicketByThread(tx, connection, threadId);

    if (ticket === undefined) {
      return ticketNotFound();
    }

    const ticketNumber = formatTicketNumber(ticket.number);

    if (ticket.status !== "open" && ticket.status !== "in_progress") {
      return notInQueue(ticketNumber, ticket.status, "changes urgency");
    }

    if (ticket.urgency === urgency) {
      return Result.ok({
        changed: false as const,
        ticketId: ticket.id,
        ticketNumber,
        urgency,
      });
    }

    const operatorId = await registerOperator(tx, connection, operator);

    await tx
      .update(ticketsTable)
      .set({ urgency })
      .where(eq(ticketsTable.id, ticket.id));
    await tx.insert(eventsTable).values({
      businessId: connection.businessId,
      type: "ticket.urgency_changed",
      subjectId: ticket.id,
      data: { from: ticket.urgency, to: urgency, operatorId },
    });
    await enqueueOutboxCommands(tx, connection, [
      {
        kind: "change_ticket_urgency",
        ticketId: ticket.id,
        urgency,
        changedBy: operator.displayName,
      },
      {
        kind: "post_to_ticket",
        ticketId: ticket.id,
        author: "system",
        authorName: "Tuntas",
        text: `${operator.displayName} changed the urgency from ${URGENCY_LABELS[ticket.urgency]} to ${URGENCY_LABELS[urgency]}.`,
      },
    ]);

    return Result.ok({
      changed: true as const,
      ticketId: ticket.id,
      ticketNumber,
      urgency,
      operatorId,
    });
  });

type LockedThreadTicket = NonNullable<
  Awaited<ReturnType<typeof findTicketByThread>>
>;

const checkOwner = async (
  tx: Transaction,
  connection: OperatorConnection,
  ticket: LockedThreadTicket,
  operator: ChannelOperator
): Promise<
  Result<
    { id: OperatorId; displayName: string },
    TicketNotInProgress | TicketOwnedByAnotherOperator
  >
> => {
  const ticketNumber = formatTicketNumber(ticket.number);

  if (ticket.status !== "in_progress") {
    return Result.err(
      new TicketNotInProgress({
        ticketNumber,
        status: ticket.status,
        message: `Only an In progress ticket changes, and this one is ${ticket.status}`,
      })
    );
  }

  if (ticket.ownerId === null) {
    throw new Error(`In progress ticket ${ticket.id} has no owner`);
  }

  const current = await findOperator(tx, connection, operator.externalId);

  if (current?.id !== ticket.ownerId) {
    return Result.err(
      new TicketOwnedByAnotherOperator({
        ticketNumber,
        ownerName: await ownerNameOf(tx, ticket.ownerId),
        message: "Only the ticket's owner changes it",
      })
    );
  }

  return Result.ok(current);
};

export type DecidedApproval = {
  ticketId: TicketId;
  ticketNumber: string;
  approvalId: ApprovalId;
  operatorId: OperatorId;
  tool: string;
} & (
  | { status: "approved"; callOutcome: "succeeded" | "failed" }
  | { status: "rejected" }
);

const decisionPost = (
  deciderName: string,
  tool: string,
  call: { outcome: "succeeded" | "failed"; result: string } | null
) =>
  call === null
    ? `${deciderName} rejected ${tool}. It wasn't called. Tell the customer.`
    : `${deciderName} approved ${tool}. The call ${call.outcome}: ${cutText(call.result, MAX_HANDOFF_RESULT_CHARACTERS)}\nTell the customer the result.`;

const makeApprovedCall = async (
  tx: Transaction,
  access: ToolAccess,
  approval: SelectApproval
) =>
  await callApprovedTool(
    access,
    approval.toolId === null
      ? undefined
      : await findRunnableTool(tx, approval.toolId),
    {
      approvalId: approval.id,
      input: approval.input,
      customerRef: approval.customerRef,
    },
    new AbortController().signal
  );

const recordDecision = async (
  tx: Transaction,
  connection: OperatorConnection,
  ticket: LockedThreadTicket,
  approval: SelectApproval,
  decider: { id: OperatorId; displayName: string },
  call: ApprovedCallResult | null
) => {
  await recordApprovalDecision(tx, approval.id, {
    status: call === null ? "rejected" : "approved",
    decidedBy: decider.id,
    callOutcome: call?.response.outcome ?? null,
    callHttpStatus: call?.response.httpStatus ?? null,
    callResult: call?.response.result ?? null,
    callDurationMs: call?.durationMs ?? null,
  });
  await tx.insert(eventsTable).values({
    businessId: connection.businessId,
    type: call === null ? "approval.rejected" : "approval.approved",
    subjectId: ticket.id,
    data: {
      approvalId: approval.id,
      operatorId: decider.id,
      tool: approval.toolName,
      callOutcome: call?.response.outcome ?? null,
    },
  });
  await enqueueOutboxCommands(tx, connection, [
    {
      kind: "post_to_ticket",
      ticketId: ticket.id,
      author: "system",
      authorName: "Tuntas",
      text: decisionPost(
        decider.displayName,
        approval.toolName,
        call === null
          ? null
          : { outcome: call.response.outcome, result: call.response.result }
      ),
    },
    {
      kind: "update_ticket",
      ticketId: ticket.id,
      ticketNumber: formatTicketNumber(ticket.number),
      status: "in_progress",
      ownerName: decider.displayName,
      approvalPending: false,
    },
  ]);
};

export const decideApproval = async (
  db: DB,
  access: ToolAccess,
  connection: OperatorConnection,
  threadId: string,
  operator: ChannelOperator,
  decision: ApprovalDecision
): Promise<
  Result<
    DecidedApproval,
    | TicketNotFound
    | ApprovalNotFound
    | ApprovalAlreadyDecided
    | TicketNotInProgress
    | TicketOwnedByAnotherOperator
  >
> =>
  await db.transaction(async (tx) => {
    const ticket = await findTicketByThread(tx, connection, threadId);

    if (ticket === undefined) {
      return ticketNotFound();
    }

    const ticketNumber = formatTicketNumber(ticket.number);
    const approval = await lockApprovalOfTicket(tx, ticket.id);

    if (approval === undefined) {
      return Result.err(
        new ApprovalNotFound({
          ticketNumber,
          message: "This ticket has no action waiting for approval",
        })
      );
    }

    if (approval.status !== "pending") {
      if (approval.decidedBy === null) {
        throw new Error(`Decided approval ${approval.id} has no decider`);
      }

      return Result.err(
        new ApprovalAlreadyDecided({
          ticketNumber,
          status: approval.status,
          deciderName: await ownerNameOf(tx, approval.decidedBy),
          message: `The action was already ${approval.status}`,
        })
      );
    }

    const owner = await checkOwner(tx, connection, ticket, operator);

    if (owner.isErr()) {
      return Result.err(owner.error);
    }

    const decider = owner.value;

    const call =
      decision === "approve"
        ? await makeApprovedCall(tx, access, approval)
        : null;

    await recordDecision(tx, connection, ticket, approval, decider, call);

    const decided = {
      ticketId: ticket.id,
      ticketNumber,
      approvalId: approval.id,
      operatorId: decider.id,
      tool: approval.toolName,
    };

    return Result.ok(
      call === null
        ? { ...decided, status: "rejected" as const }
        : {
            ...decided,
            status: "approved" as const,
            callOutcome: call.response.outcome,
          }
    );
  });

export interface OperatorMessage {
  externalId: string;
  text: string;
}

export type PostedMessage =
  | {
      visibility: "internal_note";
      ticketId: TicketId;
      internalNoteId: InternalNoteId | undefined;
    }
  | {
      visibility: "sent_to_customer";
      ticketId: TicketId;
      messageId: MessageId | undefined;
      customerTarget: OutboxTarget;
    };

export const postOperatorMessage = async (
  db: DB,
  connection: OperatorConnection,
  threadId: string,
  operator: ChannelOperator,
  message: OperatorMessage
): Promise<Result<PostedMessage, TicketNotFound>> =>
  await db.transaction(async (tx) => {
    const ticket = await findTicketByThread(tx, connection, threadId);

    if (ticket === undefined) {
      return ticketNotFound();
    }

    const author = await findOperator(tx, connection, operator.externalId);

    if (author === undefined || author.id !== ticket.ownerId) {
      const operatorId = await registerOperator(tx, connection, operator);

      const [note] = await tx
        .insert(internalNotesTable)
        .values({
          businessId: connection.businessId,
          ticketId: ticket.id,
          operatorId,
          body: message.text,
          externalChannel: connection.channel,
          externalMessageId: message.externalId,
        })
        .onConflictDoNothing()
        .returning({ id: internalNotesTable.id });

      return Result.ok({
        visibility: "internal_note" as const,
        ticketId: ticket.id,
        internalNoteId: note?.id,
      });
    }

    const [conversation] = await tx
      .update(conversationsTable)
      .set({ lastMessageAt: sql`now()` })
      .where(eq(conversationsTable.id, ticket.conversationId))
      .returning({
        channel: conversationsTable.channel,
        externalChatId: conversationsTable.externalChatId,
      });

    const customerTarget = {
      businessId: connection.businessId,
      channel: conversation.channel,
    };

    const [stored] = await tx
      .insert(messagesTable)
      .values({
        businessId: connection.businessId,
        conversationId: ticket.conversationId,
        author: "operator",
        operatorId: author.id,
        body: message.text,
        externalChannel: connection.channel,
        externalChatId: threadId,
        externalMessageId: message.externalId,
      })
      .onConflictDoNothing()
      .returning({ id: messagesTable.id });

    if (stored !== undefined) {
      await enqueueOutboxCommand(tx, customerTarget, {
        kind: "send_message",
        chatId: conversation.externalChatId,
        text: message.text,
      });
    }

    return Result.ok({
      visibility: "sent_to_customer" as const,
      ticketId: ticket.id,
      messageId: stored?.id,
      customerTarget,
    });
  });
