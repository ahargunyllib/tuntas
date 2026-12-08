import type {
  BusinessId,
  ConversationId,
  DB,
  SelectBusiness,
} from "@tuntas/db";
import { businessesTable } from "@tuntas/db";
import { Result } from "better-result";
import { eq } from "drizzle-orm";

import { parseTicketNumber } from "../../shared/ticket-number.ts";
import { ConversationNotFound, TicketNotFound } from "./errors.ts";
import {
  knowledgeDocumentTitle,
  toConversationMessage,
  toConversationSummary,
  toKnowledgeDocument,
  toTicket,
} from "./policy.ts";
import {
  findConversationSummary,
  findKnowledgeDocument,
  findTicket,
  insertKnowledgeDocument,
  listInternalNotes,
  listMessages,
  updateKnowledgeBody,
} from "./repository.ts";

export const replaceKnowledgeDocument = async (
  db: DB,
  business: SelectBusiness,
  body: string
) =>
  await db.transaction(async (tx) => {
    await tx
      .select({ id: businessesTable.id })
      .from(businessesTable)
      .where(eq(businessesTable.id, business.id))
      .for("update");

    const current = await findKnowledgeDocument(tx, business.id);

    const document =
      current === undefined
        ? await insertKnowledgeDocument(
            tx,
            business.id,
            knowledgeDocumentTitle(business),
            body
          )
        : await updateKnowledgeBody(tx, current.id, body);

    return { documentId: document.id, document: toKnowledgeDocument(document) };
  });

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
