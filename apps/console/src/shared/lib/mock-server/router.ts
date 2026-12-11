import { implement, ORPCError } from "@orpc/server";
import {
  contract,
  knowledgeDocumentIdSchema,
  mcpServerIdSchema,
  qaEntryIdSchema,
  toolIdSchema,
} from "@tuntas/contracts";
import type {
  ConversationMessage,
  ConversationSummary,
  KnowledgeDocument,
  McpServer,
  OnboardingAnswers,
  McpTool,
  Ticket,
  Tool,
} from "@tuntas/contracts";

import {
  seedConversations,
  seedCustomerTexts,
  seedKnowledgeCheck,
  seedKnowledgeDocuments,
  seedKnowledgeGaps,
  seedKnowledgeWarnings,
  seedQaEntries,
  seedTickets,
  seedIdentityEndpoint,
  seedMcpServers,
  seedMetrics,
  seedTools,
  toMockKnowledgeDocument,
} from "./seed.ts";

const KNOWLEDGE_LIMIT = 100_000;

const UNCLAIMED_MINUTES = 30;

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

const listedByMockServer = (): McpTool[] => [
  {
    toolId: toolIdSchema.parse(`tool_mock${crypto.randomUUID()}`),
    name: "get_store_hours",
    description: "Returns a store's opening hours for the coming week.",
    inputSchema: {
      type: "object",
      properties: { storeCode: { type: "string" } },
      required: ["storeCode"],
    },
    riskLevel: null,
    requiresVerifiedIdentity: false,
    offeredTo: null,
  },
];

const unchangedSync = (server: McpServer) => ({
  added: [],
  updated: server.tools.map(({ name }) => name),
  removed: [],
  skipped: [],
  unsupported: server.tools.flatMap(({ name, inputSchema }) =>
    inputSchema === null ? [name] : []
  ),
});

const notImplemented = () => {
  throw new ORPCError("NOT_IMPLEMENTED");
};

export const createMockRouter = () => {
  let knowledgeDocuments = seedKnowledgeDocuments();
  let qaEntries = seedQaEntries();
  const knowledgeCheck = seedKnowledgeCheck();
  let knowledgeWarnings = seedKnowledgeWarnings();
  let knowledgeGaps = seedKnowledgeGaps();
  let onboardingAnswers: OnboardingAnswers = {};
  let customerTexts = seedCustomerTexts();
  const conversations = seedConversations();
  const tickets = seedTickets();
  let tools = seedTools();
  let identityEndpoint = seedIdentityEndpoint();
  let mcpServers = seedMcpServers();

  const findKnowledgeDocument = (knowledgeDocumentId: string) =>
    knowledgeDocuments.find(
      (document) => document.knowledgeDocumentId === knowledgeDocumentId
    );

  const knowledgeCharacters = () =>
    knowledgeDocuments.reduce((sum, { characters }) => sum + characters, 0) +
    qaEntries.reduce(
      (sum, { question, answer }) => sum + question.length + answer.length,
      0
    );

  const addKnowledgeDocument = (document: KnowledgeDocument) => {
    knowledgeDocuments = [...knowledgeDocuments, document];

    return document;
  };

  const findKnowledgeGapSuggestion = (knowledgeGapSuggestionId: string) =>
    knowledgeGaps.suggestions.find(
      (suggestion) =>
        suggestion.knowledgeGapSuggestionId === knowledgeGapSuggestionId
    );

  const removeKnowledgeGapSuggestion = (knowledgeGapSuggestionId: string) => {
    knowledgeGaps = {
      ...knowledgeGaps,
      suggestions: knowledgeGaps.suggestions.filter(
        (suggestion) =>
          suggestion.knowledgeGapSuggestionId !== knowledgeGapSuggestionId
      ),
    };
  };

  const findQaEntry = (qaEntryId: string) =>
    qaEntries.find((entry) => entry.qaEntryId === qaEntryId);

  const findMcpServer = (mcpServerId: string) =>
    mcpServers.find((server) => server.mcpServerId === mcpServerId);

  const replaceMcpServer = (next: McpServer) => {
    mcpServers = mcpServers.map((server) =>
      server.mcpServerId === next.mcpServerId ? next : server
    );

    return next;
  };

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
      rateConversation:
        os.customerChannel.rateConversation.handler(notImplemented),
    },
    operatorChannel: {
      claimTicket: os.operatorChannel.claimTicket.handler(notImplemented),
      moveTicket: os.operatorChannel.moveTicket.handler(notImplemented),
      postMessage: os.operatorChannel.postMessage.handler(notImplemented),
      decideApproval: os.operatorChannel.decideApproval.handler(notImplemented),
      assignTicket: os.operatorChannel.assignTicket.handler(notImplemented),
      setTicketUrgency:
        os.operatorChannel.setTicketUrgency.handler(notImplemented),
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
        list: os.console.knowledge.list.handler(() => ({
          documents: knowledgeDocuments.map(
            ({ body: _body, ...summary }) => summary
          ),
          qaEntries,
          characters: knowledgeCharacters(),
          limit: KNOWLEDGE_LIMIT,
          check: knowledgeCheck,
          warnings: knowledgeWarnings,
        })),
        get: os.console.knowledge.get.handler(({ input, errors }) => {
          const document = findKnowledgeDocument(input.knowledgeDocumentId);

          if (document === undefined) {
            throw errors.KNOWLEDGE_DOCUMENT_NOT_FOUND();
          }

          return document;
        }),
        create: os.console.knowledge.create.handler(({ input, errors }) => {
          const characters = knowledgeCharacters() + input.body.length;

          if (characters > KNOWLEDGE_LIMIT) {
            throw errors.KNOWLEDGE_LIMIT_REACHED({
              data: { limit: KNOWLEDGE_LIMIT, characters },
            });
          }

          const created = toMockKnowledgeDocument({
            ...input,
            knowledgeDocumentId: knowledgeDocumentIdSchema.parse(
              `kdoc_mock${crypto.randomUUID()}`
            ),
            origin: "manual",
            updatedAt: new Date().toISOString(),
          });

          knowledgeDocuments = [...knowledgeDocuments, created];

          return created;
        }),
        update: os.console.knowledge.update.handler(({ input, errors }) => {
          const current = findKnowledgeDocument(input.knowledgeDocumentId);

          if (current === undefined) {
            throw errors.KNOWLEDGE_DOCUMENT_NOT_FOUND();
          }

          const characters =
            knowledgeCharacters() - current.characters + input.body.length;

          if (characters > KNOWLEDGE_LIMIT) {
            throw errors.KNOWLEDGE_LIMIT_REACHED({
              data: { limit: KNOWLEDGE_LIMIT, characters },
            });
          }

          const updated = toMockKnowledgeDocument({
            ...current,
            title: input.title,
            body: input.body,
            updatedAt: new Date().toISOString(),
          });

          knowledgeDocuments = knowledgeDocuments.map((document) =>
            document.knowledgeDocumentId === updated.knowledgeDocumentId
              ? updated
              : document
          );

          return updated;
        }),
        remove: os.console.knowledge.remove.handler(({ input, errors }) => {
          if (findKnowledgeDocument(input.knowledgeDocumentId) === undefined) {
            throw errors.KNOWLEDGE_DOCUMENT_NOT_FOUND();
          }

          knowledgeDocuments = knowledgeDocuments.filter(
            ({ knowledgeDocumentId }) =>
              knowledgeDocumentId !== input.knowledgeDocumentId
          );
          knowledgeWarnings = knowledgeWarnings.filter(({ sources }) =>
            sources.every(
              (source) =>
                source.kind !== "knowledge_document" ||
                source.knowledgeDocumentId !== input.knowledgeDocumentId
            )
          );
        }),
        importUrl: os.console.knowledge.importUrl.handler(({ input }) => {
          const url = new URL(input.url);

          return addKnowledgeDocument(
            toMockKnowledgeDocument({
              knowledgeDocumentId: knowledgeDocumentIdSchema.parse(
                `kdoc_mock${crypto.randomUUID()}`
              ),
              title: url.hostname,
              body: `## ${url.pathname}\n\nThe mock server doesn't fetch pages. This stands in for the text of ${url.href}.`,
              origin: "url",
              sourceUrl: url.href,
              updatedAt: new Date().toISOString(),
            })
          );
        }),
        upload: os.console.knowledge.upload.handler(async ({ input }) => {
          const text = await input.file.text();

          return addKnowledgeDocument(
            toMockKnowledgeDocument({
              knowledgeDocumentId: knowledgeDocumentIdSchema.parse(
                `kdoc_mock${crypto.randomUUID()}`
              ),
              title: input.file.name,
              body: input.file.name.endsWith(".pdf")
                ? "The mock server doesn't read PDFs."
                : text.trim(),
              origin: "upload",
              fileName: input.file.name,
              updatedAt: new Date().toISOString(),
            })
          );
        }),
        dismissWarning: os.console.knowledge.dismissWarning.handler(
          ({ input, errors }) => {
            if (
              !knowledgeWarnings.some(
                ({ knowledgeWarningId }) =>
                  knowledgeWarningId === input.knowledgeWarningId
              )
            ) {
              throw errors.KNOWLEDGE_WARNING_NOT_FOUND();
            }

            knowledgeWarnings = knowledgeWarnings.filter(
              ({ knowledgeWarningId }) =>
                knowledgeWarningId !== input.knowledgeWarningId
            );
          }
        ),
      },
      knowledgeGaps: {
        list: os.console.knowledgeGaps.list.handler(() => knowledgeGaps),
        find: os.console.knowledgeGaps.find.handler(() => {
          const now = new Date().toISOString();

          knowledgeGaps = {
            ...knowledgeGaps,
            run: { status: "succeeded", startedAt: now, finishedAt: now },
          };

          return { outcome: "nothing_new" as const };
        }),
        dismiss: os.console.knowledgeGaps.dismiss.handler(
          ({ input, errors }) => {
            if (
              findKnowledgeGapSuggestion(input.knowledgeGapSuggestionId) ===
              undefined
            ) {
              throw errors.KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND();
            }

            removeKnowledgeGapSuggestion(input.knowledgeGapSuggestionId);
          }
        ),
      },
      onboarding: {
        get: os.console.onboarding.get.handler(() => {
          const document = knowledgeDocuments.find(
            ({ origin }) => origin === "onboarding"
          );

          return {
            answers: onboardingAnswers,
            knowledgeDocumentId: document?.knowledgeDocumentId ?? null,
          };
        }),
        save: os.console.onboarding.save.handler(({ input }) => {
          onboardingAnswers = Object.fromEntries(
            Object.entries(input).filter(([, answer]) => answer !== "")
          );

          const current = knowledgeDocuments.find(
            ({ origin }) => origin === "onboarding"
          );

          const document = toMockKnowledgeDocument({
            knowledgeDocumentId:
              current?.knowledgeDocumentId ??
              knowledgeDocumentIdSchema.parse(
                `kdoc_mock${crypto.randomUUID()}`
              ),
            title: "Business basics",
            origin: "onboarding",
            body: Object.entries(onboardingAnswers)
              .map(([question, answer]) => `## ${question}\n\n${answer}`)
              .join("\n\n"),
            updatedAt: new Date().toISOString(),
          });

          knowledgeDocuments = [
            ...knowledgeDocuments.filter(
              ({ origin }) => origin !== "onboarding"
            ),
            document,
          ];

          return document;
        }),
      },
      qaEntries: {
        create: os.console.qaEntries.create.handler(({ input, errors }) => {
          if (
            input.knowledgeGapSuggestionId !== null &&
            findKnowledgeGapSuggestion(input.knowledgeGapSuggestionId) ===
              undefined
          ) {
            throw errors.KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND();
          }

          const characters =
            knowledgeCharacters() + input.question.length + input.answer.length;

          if (characters > KNOWLEDGE_LIMIT) {
            throw errors.KNOWLEDGE_LIMIT_REACHED({
              data: { limit: KNOWLEDGE_LIMIT, characters },
            });
          }

          const created = {
            question: input.question,
            answer: input.answer,
            qaEntryId: qaEntryIdSchema.parse(`qa_mock${crypto.randomUUID()}`),
            updatedAt: new Date().toISOString(),
          };

          qaEntries = [...qaEntries, created];

          if (input.knowledgeGapSuggestionId !== null) {
            removeKnowledgeGapSuggestion(input.knowledgeGapSuggestionId);
          }

          return created;
        }),
        update: os.console.qaEntries.update.handler(({ input, errors }) => {
          const current = findQaEntry(input.qaEntryId);

          if (current === undefined) {
            throw errors.QA_ENTRY_NOT_FOUND();
          }

          const updated = { ...input, updatedAt: new Date().toISOString() };

          qaEntries = qaEntries.map((entry) =>
            entry.qaEntryId === updated.qaEntryId ? updated : entry
          );

          return updated;
        }),
        remove: os.console.qaEntries.remove.handler(({ input, errors }) => {
          if (findQaEntry(input.qaEntryId) === undefined) {
            throw errors.QA_ENTRY_NOT_FOUND();
          }

          qaEntries = qaEntries.filter(
            ({ qaEntryId }) => qaEntryId !== input.qaEntryId
          );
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
          const { cursor, pageSize, outcome, customerName } = input;
          const searched = customerName?.toLocaleLowerCase() ?? null;

          const remaining = conversations
            .map(({ messages: _messages, ...summary }) => summary)
            .toSorted(newestFirst)
            .filter(
              (summary) =>
                (outcome === null || summary.outcome === outcome) &&
                (searched === null ||
                  summary.customerName
                    .toLocaleLowerCase()
                    .includes(searched)) &&
                (cursor === null || comesAfter(summary, cursor))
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
        rateReply: os.console.conversations.rateReply.handler(
          ({ input, errors }) => {
            const isReply = (message: ConversationMessage) =>
              message.author === "ai" && message.messageId === input.messageId;

            const conversation = conversations.find(({ messages }) =>
              messages.some(isReply)
            );

            if (conversation === undefined) {
              throw errors.AI_REPLY_NOT_FOUND();
            }

            const rating = {
              rating: input.rating,
              correction: input.correction,
              ratedAt: new Date().toISOString(),
            };

            conversation.messages = conversation.messages.map((message) =>
              isReply(message) && message.author === "ai"
                ? { ...message, rating }
                : message
            );

            return rating;
          }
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
        update: os.console.tools.update.handler(({ input, errors }) => {
          const stored = tools.find((tool) => tool.toolId === input.toolId);

          if (stored === undefined) {
            throw errors.TOOL_NOT_FOUND();
          }

          if (
            tools.some(
              (tool) => tool.name === input.name && tool.toolId !== input.toolId
            )
          ) {
            throw errors.TOOL_NAME_TAKEN();
          }

          if (!input.endpoint.startsWith("https://")) {
            throw errors.TOOL_ENDPOINT_NOT_ALLOWED({
              message: "A tool endpoint must use https",
            });
          }

          const { secretHeaders, ...fields } = input;

          const updated: Tool = {
            ...stored,
            ...fields,
            credentialHeaderNames:
              secretHeaders.action === "keep"
                ? stored.credentialHeaderNames
                : secretHeaders.secretHeaders.map(({ name }) => name),
            offeredTo: offeredTo(input),
          };

          tools = tools.map((tool) =>
            tool.toolId === input.toolId ? updated : tool
          );

          return updated;
        }),
        delete: os.console.tools.delete.handler(({ input, errors }) => {
          if (!tools.some((tool) => tool.toolId === input.toolId)) {
            throw errors.TOOL_NOT_FOUND();
          }

          tools = tools.filter((tool) => tool.toolId !== input.toolId);
        }),
      },
      mcpServers: {
        list: os.console.mcpServers.list.handler(() => mcpServers),
        add: os.console.mcpServers.add.handler(({ input, errors }) => {
          if (mcpServers.some((server) => server.name === input.name)) {
            throw errors.MCP_SERVER_NAME_TAKEN();
          }

          if (!input.url.startsWith("https://")) {
            throw errors.ENDPOINT_NOT_ALLOWED({
              message: "An MCP server must use https",
            });
          }

          if (input.url.includes("unreachable")) {
            throw errors.MCP_SERVER_UNREACHABLE({
              message: "The MCP server failed: fetch failed",
            });
          }

          const listed = listedByMockServer();

          const server: McpServer = {
            mcpServerId: mcpServerIdSchema.parse(
              `mcp_mock${crypto.randomUUID()}`
            ),
            name: input.name,
            url: input.url,
            credentialHeaderNames: input.secretHeaders.map(({ name }) => name),
            syncedAt: new Date().toISOString(),
            tools: listed,
          };

          mcpServers = [...mcpServers, server];

          return {
            server,
            sync: {
              added: listed.map(({ name }) => name),
              updated: [],
              removed: [],
              skipped: [],
              unsupported: [],
            },
          };
        }),
        refresh: os.console.mcpServers.refresh.handler(({ input, errors }) => {
          const found = findMcpServer(input.mcpServerId);

          if (!found) {
            throw errors.MCP_SERVER_NOT_FOUND();
          }

          const server = replaceMcpServer({
            ...found,
            syncedAt: new Date().toISOString(),
          });

          return { server, sync: unchangedSync(server) };
        }),
        configureTool: os.console.mcpServers.configureTool.handler(
          ({ input, errors }) => {
            const server = mcpServers.find((candidate) =>
              candidate.tools.some(({ toolId }) => toolId === input.toolId)
            );

            const tool = server?.tools.find(
              ({ toolId }) => toolId === input.toolId
            );

            if (!server || !tool) {
              throw errors.TOOL_NOT_FOUND();
            }

            if (input.riskLevel !== null && tool.inputSchema === null) {
              throw errors.TOOL_INPUT_UNSUPPORTED({
                message: `${tool.name} has an input Tuntas can't check, so the AI can't call it`,
              });
            }

            const configured: McpTool = {
              ...tool,
              riskLevel: input.riskLevel,
              requiresVerifiedIdentity: input.requiresVerifiedIdentity,
              offeredTo: input.riskLevel === null ? null : offeredTo(input),
            };

            replaceMcpServer({
              ...server,
              tools: server.tools.map((candidate) =>
                candidate.toolId === configured.toolId ? configured : candidate
              ),
            });

            return configured;
          }
        ),
        remove: os.console.mcpServers.remove.handler(({ input, errors }) => {
          if (!findMcpServer(input.mcpServerId)) {
            throw errors.MCP_SERVER_NOT_FOUND();
          }

          mcpServers = mcpServers.filter(
            (server) => server.mcpServerId !== input.mcpServerId
          );
        }),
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
      metrics: {
        get: os.console.metrics.get.handler(({ input }) =>
          seedMetrics(input.days, new Date())
        ),
      },
      tickets: {
        queue: os.console.tickets.queue.handler(() => ({
          tickets: tickets
            .filter(isQueued)
            .toSorted(byQueueOrder)
            .map(
              ({
                handoffSummary: _handoffSummary,
                internalNotes: _internalNotes,
                previousTicketNumber: _previousTicketNumber,
                ...ticket
              }) => ticket
            ),
          unclaimedMinutes: UNCLAIMED_MINUTES,
        })),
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
