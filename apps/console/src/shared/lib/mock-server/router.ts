import { implement, ORPCError } from "@orpc/server";
import { contract } from "@tuntas/contracts";
import type { Ticket } from "@tuntas/contracts";

import {
  seedConversations,
  seedCustomerTexts,
  seedKnowledgeDocument,
  seedTickets,
} from "./seed.ts";

const urgencyOrder = { high: 0, normal: 1, low: 2 } as const;

const isQueued = (ticket: Ticket) =>
  ticket.status === "open" || ticket.status === "in_progress";

const byQueueOrder = (left: Ticket, right: Ticket) =>
  urgencyOrder[left.urgency] - urgencyOrder[right.urgency] ||
  left.openedAt.localeCompare(right.openedAt);

const notImplemented = () => {
  throw new ORPCError("NOT_IMPLEMENTED");
};

export const createMockRouter = () => {
  let knowledgeDocument = seedKnowledgeDocument();
  let customerTexts = seedCustomerTexts();
  const conversations = seedConversations();
  const tickets = seedTickets();
  const os = implement(contract);

  return os.router({
    system: {
      ping: os.system.ping.handler(() => ({
        ok: true as const,
        serverTime: new Date().toISOString(),
      })),
    },
    customerChannel: {
      receiveMessage: os.customerChannel.receiveMessage.handler(notImplemented),
    },
    operatorChannel: {
      claimTicket: os.operatorChannel.claimTicket.handler(notImplemented),
      moveTicket: os.operatorChannel.moveTicket.handler(notImplemented),
      postMessage: os.operatorChannel.postMessage.handler(notImplemented),
    },
    outbox: {
      stream: os.outbox.stream.handler(notImplemented),
      ack: os.outbox.ack.handler(notImplemented),
    },
    signIn: {
      status: os.signIn.status.handler(() => ({
        status: "signed_in" as const,
        businessAdmin: {
          name: "Mock admin",
          email: "admin@example.com",
          image: null,
        },
      })),
    },
    console: {
      knowledge: {
        get: os.console.knowledge.get.handler(() => knowledgeDocument),
        replace: os.console.knowledge.replace.handler(({ input }) => {
          knowledgeDocument = {
            ...knowledgeDocument,
            body: input.body,
            updatedAt: new Date().toISOString(),
          };

          return knowledgeDocument;
        }),
      },
      customerTexts: {
        get: os.console.customerTexts.get.handler(() => customerTexts),
        replace: os.console.customerTexts.replace.handler(({ input }) => {
          customerTexts = input;

          return customerTexts;
        }),
      },
      conversations: {
        list: os.console.conversations.list.handler(() =>
          conversations
            .map(({ messages: _messages, ...summary }) => summary)
            .toSorted((left, right) =>
              right.lastMessageAt.localeCompare(left.lastMessageAt)
            )
        ),
        get: os.console.conversations.get.handler(({ input, errors }) => {
          const found = conversations.find(
            (candidate) => candidate.conversationId === input.conversationId
          );

          if (!found) {
            throw errors.CONVERSATION_NOT_FOUND();
          }

          return found;
        }),
      },
      tickets: {
        queue: os.console.tickets.queue.handler(() =>
          tickets
            .filter(isQueued)
            .toSorted(byQueueOrder)
            .map(
              ({
                handoffSummary: _handoffSummary,
                internalNotes: _internalNotes,
                previousTicketNumber: _previousTicketNumber,
                ...ticket
              }) => ticket
            )
        ),
        get: os.console.tickets.get.handler(({ input, errors }) => {
          const found = tickets.find(
            (candidate) => candidate.ticketNumber === input.ticketNumber
          );

          if (!found) {
            throw errors.TICKET_NOT_FOUND();
          }

          return found;
        }),
      },
    },
  });
};
