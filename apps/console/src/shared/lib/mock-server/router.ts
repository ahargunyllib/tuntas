import { implement, ORPCError } from "@orpc/server";
import { contract, toolIdSchema } from "@tuntas/contracts";
import type { ConversationSummary, Ticket, Tool } from "@tuntas/contracts";

import {
  seedConversations,
  seedCustomerTexts,
  seedKnowledgeDocument,
  seedTickets,
  seedIdentityEndpoint,
  seedTools,
} from "./seed.ts";

const urgencyOrder = { high: 0, normal: 1, low: 2 } as const;

const isQueued = (ticket: Ticket) =>
  ticket.status === "open" || ticket.status === "in_progress";

const byQueueOrder = (left: Ticket, right: Ticket) =>
  urgencyOrder[left.urgency] - urgencyOrder[right.urgency] ||
  left.openedAt.localeCompare(right.openedAt);

const newestFirst = (left: ConversationSummary, right: ConversationSummary) =>
  right.lastMessageAt.localeCompare(left.lastMessageAt) ||
  right.conversationId.localeCompare(left.conversationId);

const comesAfter = (
  summary: ConversationSummary,
  cursor: Pick<ConversationSummary, "lastMessageAt" | "conversationId">
) =>
  summary.lastMessageAt < cursor.lastMessageAt ||
  (summary.lastMessageAt === cursor.lastMessageAt &&
    summary.conversationId < cursor.conversationId);

const offeredTo = (
  tool: Pick<Tool, "requiresVerifiedIdentity">
): Tool["offeredTo"] =>
  tool.requiresVerifiedIdentity ? "verified_customers" : "every_customer";

const notImplemented = () => {
  throw new ORPCError("NOT_IMPLEMENTED");
};

export const createMockRouter = () => {
  let knowledgeDocument = seedKnowledgeDocument();
  let customerTexts = seedCustomerTexts();
  const conversations = seedConversations();
  const tickets = seedTickets();
  let tools = seedTools();
  let identityEndpoint = seedIdentityEndpoint();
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
      linkIdentity: os.customerChannel.linkIdentity.handler(notImplemented),
    },
    operatorChannel: {
      claimTicket: os.operatorChannel.claimTicket.handler(notImplemented),
      moveTicket: os.operatorChannel.moveTicket.handler(notImplemented),
      postMessage: os.operatorChannel.postMessage.handler(notImplemented),
      decideApproval: os.operatorChannel.decideApproval.handler(notImplemented),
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
        list: os.console.conversations.list.handler(({ input }) => {
          const { cursor, pageSize } = input;

          const remaining = conversations
            .map(({ messages: _messages, ...summary }) => summary)
            .toSorted(newestFirst)
            .filter(
              (summary) => cursor === null || comesAfter(summary, cursor)
            );

          const page = remaining.slice(0, pageSize);
          const last = page.at(-1);

          return {
            conversations: page,
            nextCursor:
              remaining.length > pageSize && last !== undefined
                ? {
                    lastMessageAt: last.lastMessageAt,
                    conversationId: last.conversationId,
                  }
                : null,
          };
        }),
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
      tools: {
        list: os.console.tools.list.handler(() => tools),
        create: os.console.tools.create.handler(({ input, errors }) => {
          if (tools.some((tool) => tool.name === input.name)) {
            throw errors.TOOL_NAME_TAKEN();
          }

          if (!input.endpoint.startsWith("https://")) {
            throw errors.TOOL_ENDPOINT_NOT_ALLOWED({
              message: "A tool endpoint must use https",
            });
          }

          const { secretHeaders, ...fields } = input;

          const tool: Tool = {
            ...fields,
            toolId: toolIdSchema.parse(`tool_mock${crypto.randomUUID()}`),
            credentialHeaderNames: secretHeaders.map(({ name }) => name),
            offeredTo: offeredTo(input),
            createdAt: new Date().toISOString(),
          };

          tools = [...tools, tool];

          return tool;
        }),
        delete: os.console.tools.delete.handler(({ input, errors }) => {
          if (!tools.some((tool) => tool.toolId === input.toolId)) {
            throw errors.TOOL_NOT_FOUND();
          }

          tools = tools.filter((tool) => tool.toolId !== input.toolId);
        }),
      },
      mcpServers: {
        list: os.console.mcpServers.list.handler(notImplemented),
        add: os.console.mcpServers.add.handler(notImplemented),
        refresh: os.console.mcpServers.refresh.handler(notImplemented),
        configureTool:
          os.console.mcpServers.configureTool.handler(notImplemented),
        remove: os.console.mcpServers.remove.handler(notImplemented),
      },
      identityEndpoint: {
        get: os.console.identityEndpoint.get.handler(() => identityEndpoint),
        replace: os.console.identityEndpoint.replace.handler(
          ({ input, errors }) => {
            if (!input.endpoint.startsWith("https://")) {
              throw errors.ENDPOINT_NOT_ALLOWED({
                message: "A tool endpoint must use https",
              });
            }

            identityEndpoint = {
              endpoint: input.endpoint,
              credentialHeaderNames: input.secretHeaders.map(
                ({ name }) => name
              ),
            };

            return identityEndpoint;
          }
        ),
        remove: os.console.identityEndpoint.remove.handler(() => {
          identityEndpoint = null;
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
