import {
  businessesTable,
  eventsTable,
  operatorsTable,
  ticketsTable,
} from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  DB,
  OperatorId,
  SelectTicket,
  TicketId,
} from "@tuntas/db";
import { Result } from "better-result";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { createRequestLogger } from "evlog";

import type { Executor, Transaction } from "../../shared/database.ts";
import { formatTicketNumber } from "../../shared/ticket-number.ts";
import { startWorker } from "../../shared/worker.ts";
import type { WorkerOptions } from "../../shared/worker.ts";
import { hasPendingApproval } from "../approvals/repository.ts";
import { closeConversation } from "../conversations/service.ts";
import type { OutboxRelay, OutboxTarget } from "../outbox/relay.ts";
import {
  enqueueOutboxCommand,
  enqueueOutboxCommands,
} from "../outbox/service.ts";
import { TicketNotFound, TicketNotResolved } from "./errors.ts";
import { routeCustomerMessage } from "./policy.ts";

export const operatorTarget = (businessId: BusinessId): OutboxTarget => ({
  businessId,
  channel: "discord",
});

const latestTicketOf = (tx: Transaction, conversationId: ConversationId) =>
  tx
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.conversationId, conversationId))
    .orderBy(desc(ticketsTable.createdAt))
    .limit(1);

export const lockTicketOfConversation = async (
  tx: Transaction,
  conversationId: ConversationId
): Promise<SelectTicket | undefined> => {
  const [ticket] = await latestTicketOf(tx, conversationId).for("update");

  return ticket;
};

export const findTicketOfConversation = async (
  tx: Transaction,
  conversationId: ConversationId
): Promise<SelectTicket | undefined> => {
  const [ticket] = await latestTicketOf(tx, conversationId);

  return ticket;
};

export const postCustomerMessagesToTicket = async (
  tx: Executor,
  ticket: Pick<SelectTicket, "id" | "businessId">,
  customerName: string,
  texts: readonly string[]
) => {
  await enqueueOutboxCommands(
    tx,
    operatorTarget(ticket.businessId),
    texts.map((text) => ({
      kind: "post_to_ticket" as const,
      ticketId: ticket.id,
      author: "customer" as const,
      authorName: customerName,
      text,
    }))
  );
};

const ownerNameOf = async (tx: Transaction, ownerId: OperatorId | null) => {
  if (ownerId === null) {
    return null;
  }

  const [owner] = await tx
    .select({ displayName: operatorsTable.displayName })
    .from(operatorsTable)
    .where(eq(operatorsTable.id, ownerId))
    .limit(1);

  return owner.displayName;
};

export type TicketRoute =
  | { ticketId: TicketId; route: "kept_out_of_locked_ticket" }
  | { ticketId: TicketId; route: "posted" }
  | { ticketId: TicketId; route: "reopened"; status: SelectTicket["status"] };

export const routeCustomerMessageToTicket = async (
  tx: Transaction,
  ticket: SelectTicket,
  customerName: string,
  text: string
): Promise<TicketRoute> => {
  const route = routeCustomerMessage(ticket.status, ticket.ownerId !== null);

  if (route.action === "keep_out_of_locked_ticket") {
    return { ticketId: ticket.id, route: "kept_out_of_locked_ticket" };
  }

  await postCustomerMessagesToTicket(tx, ticket, customerName, [text]);

  if (route.reopenAs === null) {
    return { ticketId: ticket.id, route: "posted" };
  }

  await tx
    .update(ticketsTable)
    .set({
      status: route.reopenAs,
      waitingOnCustomerAt: null,
      resolvedAt: null,
    })
    .where(eq(ticketsTable.id, ticket.id));
  await tx.insert(eventsTable).values({
    businessId: ticket.businessId,
    type: "ticket.reopened",
    subjectId: ticket.id,
    data: { from: ticket.status, to: route.reopenAs },
  });
  await enqueueOutboxCommand(tx, operatorTarget(ticket.businessId), {
    kind: "update_ticket",
    ticketId: ticket.id,
    ticketNumber: formatTicketNumber(ticket.number),
    status: route.reopenAs,
    ownerName: await ownerNameOf(tx, ticket.ownerId),
    approvalPending: await hasPendingApproval(tx, ticket.id),
  });

  return { ticketId: ticket.id, route: "reopened", status: route.reopenAs };
};

export interface ClosedTicket {
  ticketId: TicketId;
  conversationId: ConversationId;
  operatorTarget: OutboxTarget;
  customerTarget: OutboxTarget | null;
}

type LockedTicket = Pick<
  SelectTicket,
  "id" | "businessId" | "number" | "ownerId" | "conversationId"
>;

const closeLockedTicket = async (
  tx: Transaction,
  ticket: LockedTicket
): Promise<ClosedTicket> => {
  await tx
    .update(ticketsTable)
    .set({ status: "closed", closedAt: sql`now()` })
    .where(eq(ticketsTable.id, ticket.id));
  await tx.insert(eventsTable).values({
    businessId: ticket.businessId,
    type: "ticket.closed",
    subjectId: ticket.id,
    data: {},
  });
  await enqueueOutboxCommand(tx, operatorTarget(ticket.businessId), {
    kind: "update_ticket",
    ticketId: ticket.id,
    ticketNumber: formatTicketNumber(ticket.number),
    status: "closed",
    ownerName: await ownerNameOf(tx, ticket.ownerId),
    approvalPending: await hasPendingApproval(tx, ticket.id),
  });

  const customerTarget = await closeConversation(
    tx,
    ticket.conversationId,
    "escalated",
    "ticket_closed"
  );

  return {
    ticketId: ticket.id,
    conversationId: ticket.conversationId,
    operatorTarget: operatorTarget(ticket.businessId),
    customerTarget,
  };
};

export const closeTicket = async (
  db: DB,
  ticketId: TicketId
): Promise<Result<ClosedTicket, TicketNotFound | TicketNotResolved>> =>
  await db.transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(ticketsTable)
      .where(eq(ticketsTable.id, ticketId))
      .for("update");

    if (ticket === undefined) {
      return Result.err(
        new TicketNotFound({ message: "The Ticket doesn't exist" })
      );
    }

    if (ticket.status !== "resolved") {
      return Result.err(
        new TicketNotResolved({
          status: ticket.status,
          message: "Only a Resolved Ticket closes",
        })
      );
    }

    return Result.ok(await closeLockedTicket(tx, ticket));
  });

const lockTicketWithoutReply = async (
  tx: Transaction,
  status: "waiting_on_customer" | "resolved"
): Promise<LockedTicket | undefined> => {
  const since =
    status === "resolved"
      ? ticketsTable.resolvedAt
      : ticketsTable.waitingOnCustomerAt;

  const [ticket] = await tx
    .select({
      id: ticketsTable.id,
      businessId: ticketsTable.businessId,
      number: ticketsTable.number,
      ownerId: ticketsTable.ownerId,
      conversationId: ticketsTable.conversationId,
    })
    .from(ticketsTable)
    .innerJoin(businessesTable, eq(businessesTable.id, ticketsTable.businessId))
    .where(
      and(
        eq(ticketsTable.status, status),
        sql`${since} < now() - make_interval(days => ${businessesTable.ticketNoReplyDays})`
      )
    )
    .orderBy(asc(since))
    .limit(1)
    .for("update", { of: ticketsTable, skipLocked: true });

  return ticket;
};

const resolveLockedTicket = async (tx: Transaction, ticket: LockedTicket) => {
  await tx
    .update(ticketsTable)
    .set({
      status: "resolved",
      resolvedAt: sql`now()`,
      waitingOnCustomerAt: null,
    })
    .where(eq(ticketsTable.id, ticket.id));
  await tx.insert(eventsTable).values({
    businessId: ticket.businessId,
    type: "ticket.resolved",
    subjectId: ticket.id,
    data: { reason: "no_customer_reply" },
  });
  await enqueueOutboxCommand(tx, operatorTarget(ticket.businessId), {
    kind: "update_ticket",
    ticketId: ticket.id,
    ticketNumber: formatTicketNumber(ticket.number),
    status: "resolved",
    ownerName: await ownerNameOf(tx, ticket.ownerId),
    approvalPending: await hasPendingApproval(tx, ticket.id),
  });
};

export interface TicketWithoutReply {
  ticketId: TicketId;
  businessId: BusinessId;
  became: "resolved" | "closed";
  customerTarget: OutboxTarget | null;
}

export const moveNextTicketWithoutReply = async (
  db: DB
): Promise<TicketWithoutReply | null> =>
  await db.transaction(async (tx) => {
    const waiting = await lockTicketWithoutReply(tx, "waiting_on_customer");

    if (waiting !== undefined) {
      await resolveLockedTicket(tx, waiting);

      return {
        ticketId: waiting.id,
        businessId: waiting.businessId,
        became: "resolved" as const,
        customerTarget: null,
      };
    }

    const resolved = await lockTicketWithoutReply(tx, "resolved");

    if (resolved === undefined) {
      return null;
    }

    const closed = await closeLockedTicket(tx, resolved);

    return {
      ticketId: resolved.id,
      businessId: resolved.businessId,
      became: "closed" as const,
      customerTarget: closed.customerTarget,
    };
  });

const moveNextAndNotify = async (db: DB, outboxRelay: OutboxRelay) => {
  const moved = await moveNextTicketWithoutReply(db);

  if (moved === null) {
    return false;
  }

  outboxRelay.notify(operatorTarget(moved.businessId));

  if (moved.customerTarget !== null) {
    outboxRelay.notify(moved.customerTarget);
  }

  const log = createRequestLogger({ operation: "ticket_no_reply" });
  log.set({
    business: { id: moved.businessId },
    ticket: { id: moved.ticketId, became: moved.became },
  });
  log.emit();

  return true;
};

export const startNoReplyWorker = (
  db: DB,
  outboxRelay: OutboxRelay,
  options: Omit<WorkerOptions, "name" | "lanes" | "wakeDelayMs">,
  shutdown: AbortSignal
) =>
  startWorker(
    async () => await moveNextAndNotify(db, outboxRelay),
    { ...options, name: "ticket_no_reply", lanes: 1, wakeDelayMs: 0 },
    shutdown
  );

export interface RemindedTicket {
  ticketId: TicketId;
  businessId: BusinessId;
  waitedMinutes: number;
}

export const remindNextUnclaimedTicket = async (
  db: DB
): Promise<RemindedTicket | null> =>
  await db.transaction(async (tx) => {
    const [ticket] = await tx
      .select({
        id: ticketsTable.id,
        businessId: ticketsTable.businessId,
        number: ticketsTable.number,
        waitedMinutes: businessesTable.ticketUnclaimedMinutes,
      })
      .from(ticketsTable)
      .innerJoin(
        businessesTable,
        eq(businessesTable.id, ticketsTable.businessId)
      )
      .where(
        and(
          eq(ticketsTable.status, "open"),
          isNull(ticketsTable.ownerId),
          isNull(ticketsTable.unclaimedReminderAt),
          sql`${ticketsTable.queuedAt} < now() - make_interval(mins => ${businessesTable.ticketUnclaimedMinutes})`
        )
      )
      .orderBy(asc(ticketsTable.queuedAt))
      .limit(1)
      .for("update", { of: ticketsTable, skipLocked: true });

    if (ticket === undefined) {
      return null;
    }

    await tx
      .update(ticketsTable)
      .set({ unclaimedReminderAt: sql`now()` })
      .where(eq(ticketsTable.id, ticket.id));
    await tx.insert(eventsTable).values({
      businessId: ticket.businessId,
      type: "ticket.unclaimed_reminder_sent",
      subjectId: ticket.id,
      data: { waitedMinutes: ticket.waitedMinutes },
    });
    await enqueueOutboxCommand(tx, operatorTarget(ticket.businessId), {
      kind: "remind_unclaimed_ticket",
      ticketId: ticket.id,
      ticketNumber: formatTicketNumber(ticket.number),
      waitedMinutes: ticket.waitedMinutes,
    });

    return {
      ticketId: ticket.id,
      businessId: ticket.businessId,
      waitedMinutes: ticket.waitedMinutes,
    };
  });

const remindNextAndNotify = async (db: DB, outboxRelay: OutboxRelay) => {
  const reminded = await remindNextUnclaimedTicket(db);

  if (reminded === null) {
    return false;
  }

  outboxRelay.notify(operatorTarget(reminded.businessId));

  const log = createRequestLogger({ operation: "ticket_unclaimed_reminder" });
  log.set({
    business: { id: reminded.businessId },
    ticket: { id: reminded.ticketId, waitedMinutes: reminded.waitedMinutes },
  });
  log.emit();

  return true;
};

export const startUnclaimedReminderWorker = (
  db: DB,
  outboxRelay: OutboxRelay,
  options: Omit<WorkerOptions, "name" | "lanes" | "wakeDelayMs">,
  shutdown: AbortSignal
) =>
  startWorker(
    async () => await remindNextAndNotify(db, outboxRelay),
    { ...options, name: "ticket_unclaimed_reminder", lanes: 1, wakeDelayMs: 0 },
    shutdown
  );
