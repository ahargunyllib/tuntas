import { os } from "../../orpc.ts";
import { signedInBusinessAdmin } from "../sign-in/middleware.ts";
import { consoleBusiness } from "./business.ts";
import {
  emptyKnowledgeDocument,
  toConversationPage,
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

const consoleOs = os.console.use(signedInBusinessAdmin);

export const consoleRouter = {
  knowledge: {
    get: consoleOs.knowledge.get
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
    replace: consoleOs.knowledge.replace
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
    get: consoleOs.customerTexts.get
      .use(consoleBusiness)
      .handler(({ context }) => toCustomerTexts(context.business)),
    replace: consoleOs.customerTexts.replace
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
    list: consoleOs.conversations.list
      .use(consoleBusiness)
      .handler(async ({ context, input }) => {
        const rows = await listConversationSummaries(
          context.db,
          context.business.id,
          input.cursor === null
            ? null
            : {
                lastMessageAt: new Date(input.cursor.lastMessageAt),
                conversationId: input.cursor.conversationId,
              },
          input.pageSize + 1
        );

        const page = toConversationPage(rows, input.pageSize);

        context.log.set({
          conversations: {
            count: page.conversations.length,
            paged: input.cursor !== null,
            hasMore: page.nextCursor !== null,
          },
        });

        return page;
      }),
    get: consoleOs.conversations.get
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
    queue: consoleOs.tickets.queue
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const tickets = await listQueuedTickets(
          context.db,
          context.business.id
        );

        context.log.set({ tickets: { count: tickets.length } });

        return tickets.map(toQueuedTicket);
      }),
    get: consoleOs.tickets.get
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
