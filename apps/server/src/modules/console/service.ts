import type { BusinessId, ConversationId, DB } from "@tuntas/db";
import { Result } from "better-result";

import { parseTicketNumber } from "../../shared/ticket-number.ts";
import { ConversationNotFound, TicketNotFound } from "./errors.ts";
import {
  toConversationMessage,
  toConversationSummary,
  toTicket,
} from "./policy.ts";
import {
  findConversationSummary,
  findTicket,
  listInternalNotes,
  listMessages,
} from "./repository.ts";

export const getConversation = async (
  db: DB,
  businessId: BusinessId,
  conversationId: ConversationId
) => {
  const summary = await findConversationSummary(db, businessId, conversationId);

  if (summary === undefined) {
    return Result.err(
      new ConversationNotFound({
        message: `No Conversation ${conversationId} in Business ${businessId}`,
      })
    );
  }

  const messages = await listMessages(db, conversationId);

  return Result.ok({
    ...toConversationSummary(summary),
    messages: messages.map(toConversationMessage),
  });
};

export const getTicket = async (
  db: DB,
  businessId: BusinessId,
  ticketNumber: string
) => {
  const number = parseTicketNumber(ticketNumber);

  const ticket =
    number === null ? undefined : await findTicket(db, businessId, number);

  if (ticket === undefined) {
    return Result.err(
      new TicketNotFound({
        message: `No Ticket ${ticketNumber} in Business ${businessId}`,
      })
    );
  }

  const internalNotes = await listInternalNotes(db, ticket.ticketId);

  return Result.ok({
    ticketId: ticket.ticketId,
    ticket: toTicket(ticket, internalNotes),
  });
};
