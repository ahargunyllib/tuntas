import { eventsTable, operatorsTable, ticketsTable } from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  DB,
  OperatorId,
  SelectTicket,
  TicketId,
} from "@tuntas/db";
import { Result } from "better-result";
import { desc, eq, sql } from "drizzle-orm";

import type { Executor, Transaction } from "../../shared/database.ts";
import { formatTicketNumber } from "../../shared/ticket-number.ts";
import { closeConversation } from "../conversations/service.ts";
import type { OutboxTarget } from "../outbox/relay.ts";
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
    .set({ status: route.reopenAs, resolvedAt: null })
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
  });

  return { ticketId: ticket.id, route: "reopened", status: route.reopenAs };
};

export interface ClosedTicket {
  ticketId: TicketId;
  conversationId: ConversationId;
  operatorTarget: OutboxTarget;
}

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
    });
    await closeConversation(
      tx,
      ticket.conversationId,
      "escalated",
      "ticket_closed"
    );

    return Result.ok({
      ticketId: ticket.id,
      conversationId: ticket.conversationId,
      operatorTarget: operatorTarget(ticket.businessId),
    });
  });
