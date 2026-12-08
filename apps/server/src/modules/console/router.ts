import { os } from "../../orpc.ts";
import { consoleBusiness } from "./business.ts";
import {
  emptyKnowledgeDocument,
  toConversationSummary,
  toCustomerTexts,
  toKnowledgeDocument,
  toQueuedTicket,
} from "./policy.ts";
import {
  findKnowledgeDocument,
  listConversationSummaries,
  listQueuedTickets,
  updateCustomerTexts,
} from "./repository.ts";
import {
  getConversation,
  getTicket,
  replaceKnowledgeDocument,
} from "./service.ts";

export const consoleRouter = {
  knowledge: {
    get: os.console.knowledge.get
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const document = await findKnowledgeDocument(
          context.db,
          context.business.id
        );

        if (document === undefined) {
          context.log.set({ knowledgeDocument: { found: false } });

          return emptyKnowledgeDocument(context.business);
        }

        context.log.set({ knowledgeDocument: { id: document.id } });

        return toKnowledgeDocument(document);
      }),
    replace: os.console.knowledge.replace
      .use(consoleBusiness)
      .handler(async ({ context, input }) => {
        const { documentId, document } = await replaceKnowledgeDocument(
          context.db,
          context.business,
          input.body
        );

        context.log.set({
          knowledgeDocument: { id: documentId, length: input.body.length },
        });

        return document;
      }),
  },
  customerTexts: {
    get: os.console.customerTexts.get
      .use(consoleBusiness)
      .handler(({ context }) => toCustomerTexts(context.business)),
    replace: os.console.customerTexts.replace
      .use(consoleBusiness)
      .handler(async ({ context, input }) => {
        const business = await updateCustomerTexts(
          context.db,
          context.business.id,
          input
        );

        context.log.set({
          customerTexts: {
            delayNoticeLength: input.delayNotice.length,
            aiUnavailableHandoverLength: input.aiUnavailableHandover.length,
          },
        });

        return toCustomerTexts(business);
      }),
  },
  conversations: {
    list: os.console.conversations.list
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const summaries = await listConversationSummaries(
          context.db,
          context.business.id
        );

        context.log.set({ conversations: { count: summaries.length } });

        return summaries.map(toConversationSummary);
      }),
    get: os.console.conversations.get
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const found = await getConversation(
          context.db,
          context.business.id,
          input.conversationId
        );

        if (found.isErr()) {
          throw found.error.match({
            ConversationNotFound: () => errors.CONVERSATION_NOT_FOUND(),
          });
        }

        context.log.set({
          conversation: {
            id: found.value.conversationId,
            messages: found.value.messages.length,
          },
        });

        return found.value;
      }),
  },
  tickets: {
    queue: os.console.tickets.queue
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const tickets = await listQueuedTickets(
          context.db,
          context.business.id
        );

        context.log.set({ tickets: { count: tickets.length } });

        return tickets.map(toQueuedTicket);
      }),
    get: os.console.tickets.get
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const found = await getTicket(
          context.db,
          context.business.id,
          input.ticketNumber
        );

        if (found.isErr()) {
          throw found.error.match({
            TicketNotFound: () => errors.TICKET_NOT_FOUND(),
          });
        }

        context.log.set({
          ticket: {
            id: found.value.ticketId,
            internalNotes: found.value.ticket.internalNotes.length,
          },
        });

        return found.value.ticket;
      }),
  },
};
