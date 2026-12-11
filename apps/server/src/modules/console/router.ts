import { os } from "../../orpc.ts";
import {
  removeIdentityEndpoint,
  saveIdentityEndpoint,
} from "../identity/service.ts";
import {
  dismissKnowledgeGapSuggestion,
  findKnowledgeGaps,
  listKnowledgeGaps,
} from "../knowledge-gaps/service.ts";
import {
  dismissKnowledgeWarning,
  knowledgeHealth,
} from "../knowledge/check-service.ts";
import {
  addKnowledgeDocument,
  addQaEntry,
  editKnowledgeDocument,
  editQaEntry,
  getKnowledgeDocument,
  getOnboarding,
  importKnowledgeFromFile,
  importKnowledgeFromUrl,
  listKnowledge,
  removeKnowledgeDocument,
  removeQaEntry,
  saveOnboarding,
} from "../knowledge/service.ts";
import { toMcpServerView, toMcpToolView } from "../mcp/policy.ts";
import {
  addMcpServer,
  configureMcpTool,
  findMcpServerWithTools,
  listMcpServers,
  removeMcpServer,
  syncMcpServer,
} from "../mcp/service.ts";
import { metricsPeriod } from "../metrics/policy.ts";
import { computeMetrics } from "../metrics/service.ts";
import { rateAiReply } from "../ratings/service.ts";
import { signedInBusinessAdmin } from "../sign-in/middleware.ts";
import { toToolView } from "../tools/policy.ts";
import {
  editTool,
  listTools,
  registerTool,
  removeTool,
} from "../tools/service.ts";
import { consoleBusiness } from "./business.ts";
import {
  toConversationPage,
  toCustomerTexts,
  toKnowledgeCheck,
  toKnowledgeDocument,
  toKnowledgeDocumentSummary,
  toKnowledgeGaps,
  toKnowledgeWarning,
  toAiReplyRating,
  toQaEntry,
  toQueuedTicket,
} from "./policy.ts";
import {
  listConversationSummaries,
  listQueuedTickets,
  updateCustomerTexts,
} from "./repository.ts";
import { getConversation, getTicket } from "./service.ts";

const consoleOs = os.console.use(signedInBusinessAdmin);

export const consoleRouter = {
  knowledge: {
    list: consoleOs.knowledge.list
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const knowledge = await listKnowledge(context.db, context.business.id);
        const health = await knowledgeHealth(context.db, context.business.id);

        context.log.set({
          knowledge: {
            documents: knowledge.documents.length,
            qaEntries: knowledge.qaEntries.length,
            characters: knowledge.characters,
            warnings: health.warnings.length,
            check: health.check?.status ?? "none",
          },
        });

        return {
          documents: knowledge.documents.map(toKnowledgeDocumentSummary),
          qaEntries: knowledge.qaEntries.map(toQaEntry),
          characters: knowledge.characters,
          limit: knowledge.limit,
          check: toKnowledgeCheck(health.check),
          warnings: health.warnings.map(toKnowledgeWarning),
        };
      }),
    get: consoleOs.knowledge.get
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        context.log.set({
          knowledgeDocument: { id: input.knowledgeDocumentId },
        });

        const found = await getKnowledgeDocument(
          context.db,
          context.business.id,
          input.knowledgeDocumentId
        );

        if (found.isErr()) {
          throw found.error.match({
            KnowledgeDocumentNotFound: () =>
              errors.KNOWLEDGE_DOCUMENT_NOT_FOUND(),
          });
        }

        return toKnowledgeDocument(found.value);
      }),
    create: consoleOs.knowledge.create
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const added = await addKnowledgeDocument(
          context.db,
          context.business.id,
          { ...input, origin: "manual" }
        );

        if (added.isErr()) {
          throw added.error.match({
            KnowledgeLimitReached: ({ limit, characters }) =>
              errors.KNOWLEDGE_LIMIT_REACHED({ data: { limit, characters } }),
          });
        }

        context.log.set({
          knowledgeDocument: {
            id: added.value.id,
            origin: added.value.origin,
            length: added.value.body.length,
          },
        });

        return toKnowledgeDocument(added.value);
      }),
    update: consoleOs.knowledge.update
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const { knowledgeDocumentId, ...changes } = input;

        context.log.set({
          knowledgeDocument: {
            id: knowledgeDocumentId,
            length: changes.body.length,
          },
        });

        const edited = await editKnowledgeDocument(
          context.db,
          context.business.id,
          knowledgeDocumentId,
          changes
        );

        if (edited.isErr()) {
          throw edited.error.match({
            KnowledgeDocumentNotFound: () =>
              errors.KNOWLEDGE_DOCUMENT_NOT_FOUND(),
            KnowledgeLimitReached: ({ limit, characters }) =>
              errors.KNOWLEDGE_LIMIT_REACHED({ data: { limit, characters } }),
          });
        }

        return toKnowledgeDocument(edited.value);
      }),
    remove: consoleOs.knowledge.remove
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        context.log.set({
          knowledgeDocument: { id: input.knowledgeDocumentId },
        });

        const removed = await removeKnowledgeDocument(
          context.db,
          context.business.id,
          input.knowledgeDocumentId
        );

        if (removed.isErr()) {
          throw removed.error.match({
            KnowledgeDocumentNotFound: () =>
              errors.KNOWLEDGE_DOCUMENT_NOT_FOUND(),
          });
        }
      }),
    importUrl: consoleOs.knowledge.importUrl
      .use(consoleBusiness)
      .handler(async ({ context, input, errors, signal }) => {
        const url = new URL(input.url);
        context.log.set({
          knowledgeImport: { kind: "url", host: url.hostname },
        });

        const imported = await importKnowledgeFromUrl(
          context.db,
          context.tools.http,
          context.business.id,
          input.url,
          signal ?? new AbortController().signal
        );

        if (imported.isErr()) {
          context.log.set({
            knowledgeImport: { failure: imported.error._tag },
          });

          throw imported.error.match({
            KnowledgeSourceNotAllowed: ({ message }) =>
              errors.KNOWLEDGE_SOURCE_NOT_ALLOWED({ message }),
            KnowledgeSourceUnreachable: ({ message }) =>
              errors.KNOWLEDGE_SOURCE_UNREACHABLE({ message }),
            KnowledgeSourceUnsupported: ({ message }) =>
              errors.KNOWLEDGE_SOURCE_UNSUPPORTED({ message }),
            KnowledgeSourceEmpty: ({ message }) =>
              errors.KNOWLEDGE_SOURCE_EMPTY({ message }),
            KnowledgeLimitReached: ({ limit, characters }) =>
              errors.KNOWLEDGE_LIMIT_REACHED({ data: { limit, characters } }),
          });
        }

        context.log.set({
          knowledgeDocument: {
            id: imported.value.id,
            origin: imported.value.origin,
            length: imported.value.body.length,
          },
        });

        return toKnowledgeDocument(imported.value);
      }),
    upload: consoleOs.knowledge.upload
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        context.log.set({
          knowledgeImport: { kind: "upload", bytes: input.file.size },
        });

        const imported = await importKnowledgeFromFile(
          context.db,
          context.business.id,
          input.file
        );

        if (imported.isErr()) {
          context.log.set({
            knowledgeImport: { failure: imported.error._tag },
          });

          throw imported.error.match({
            KnowledgeSourceUnsupported: ({ message }) =>
              errors.KNOWLEDGE_SOURCE_UNSUPPORTED({ message }),
            KnowledgeSourceEmpty: ({ message }) =>
              errors.KNOWLEDGE_SOURCE_EMPTY({ message }),
            KnowledgeLimitReached: ({ limit, characters }) =>
              errors.KNOWLEDGE_LIMIT_REACHED({ data: { limit, characters } }),
          });
        }

        context.log.set({
          knowledgeDocument: {
            id: imported.value.id,
            origin: imported.value.origin,
            length: imported.value.body.length,
          },
        });

        return toKnowledgeDocument(imported.value);
      }),
    dismissWarning: consoleOs.knowledge.dismissWarning
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        context.log.set({
          knowledgeWarning: { id: input.knowledgeWarningId },
        });

        const dismissed = await dismissKnowledgeWarning(
          context.db,
          context.business.id,
          input.knowledgeWarningId,
          context.businessAdmin.id
        );

        if (dismissed.isErr()) {
          throw dismissed.error.match({
            KnowledgeWarningNotFound: () =>
              errors.KNOWLEDGE_WARNING_NOT_FOUND(),
          });
        }

        context.log.set({ knowledgeWarning: { kind: dismissed.value.kind } });
      }),
  },
  knowledgeGaps: {
    list: consoleOs.knowledgeGaps.list
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const gaps = await listKnowledgeGaps(context.db, context.business.id);

        context.log.set({
          knowledgeGaps: {
            suggestions: gaps.suggestions.length,
            run: gaps.run?.status ?? "none",
          },
        });

        return toKnowledgeGaps(gaps);
      }),
    find: consoleOs.knowledgeGaps.find
      .use(consoleBusiness)
      .handler(async ({ context, errors, signal }) => {
        if (context.model === null) {
          throw errors.AI_UNAVAILABLE();
        }

        const found = await findKnowledgeGaps(
          { db: context.db, model: context.model },
          context.business,
          signal ?? new AbortController().signal
        );

        if (found.isErr()) {
          context.log.set({ knowledgeGaps: { error: found.error._tag } });

          throw found.error.match({
            KnowledgeGapsRunning: () => errors.KNOWLEDGE_GAPS_RUNNING(),
            ModelCallFailed: () => errors.KNOWLEDGE_GAPS_FAILED(),
            InvalidDecision: () => errors.KNOWLEDGE_GAPS_FAILED(),
            RunTimedOut: () => errors.KNOWLEDGE_GAPS_FAILED(),
          });
        }

        const finding = found.value;

        context.log.set({
          knowledgeGaps:
            finding.outcome === "nothing_new"
              ? { outcome: finding.outcome, tickets: finding.tickets }
              : {
                  outcome: finding.outcome,
                  tickets: finding.tickets,
                  groupsFound: finding.groupsFound,
                  suggestionsRaised: finding.suggestionsRaised,
                  model: finding.usage.model,
                  inputTokens: finding.usage.inputTokens,
                  outputTokens: finding.usage.outputTokens,
                  costUsd: finding.usage.costUsd,
                },
        });

        return { outcome: finding.outcome };
      }),
    dismiss: consoleOs.knowledgeGaps.dismiss
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        context.log.set({
          knowledgeGapSuggestion: { id: input.knowledgeGapSuggestionId },
        });

        const dismissed = await dismissKnowledgeGapSuggestion(
          context.db,
          context.business.id,
          input.knowledgeGapSuggestionId,
          context.businessAdmin.id
        );

        if (dismissed.isErr()) {
          throw dismissed.error.match({
            KnowledgeGapSuggestionNotFound: () =>
              errors.KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND(),
          });
        }
      }),
  },
  onboarding: {
    get: consoleOs.onboarding.get
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const onboarding = await getOnboarding(context.db, context.business.id);

        context.log.set({
          onboarding: { answered: Object.keys(onboarding.answers).length },
        });

        return onboarding;
      }),
    save: consoleOs.onboarding.save
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const saved = await saveOnboarding(
          context.db,
          context.business.id,
          input
        );

        if (saved.isErr()) {
          throw saved.error.match({
            KnowledgeLimitReached: ({ limit, characters }) =>
              errors.KNOWLEDGE_LIMIT_REACHED({ data: { limit, characters } }),
          });
        }

        context.log.set({
          knowledgeDocument: {
            id: saved.value.id,
            origin: saved.value.origin,
            length: saved.value.body.length,
          },
          onboarding: {
            answered: Object.keys(saved.value.onboardingAnswers ?? {}).length,
          },
        });

        return toKnowledgeDocument(saved.value);
      }),
  },
  qaEntries: {
    create: consoleOs.qaEntries.create
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const { knowledgeGapSuggestionId, ...entry } = input;

        const added = await addQaEntry(
          context.db,
          context.business.id,
          entry,
          knowledgeGapSuggestionId
        );

        if (added.isErr()) {
          throw added.error.match({
            KnowledgeLimitReached: ({ limit, characters }) =>
              errors.KNOWLEDGE_LIMIT_REACHED({ data: { limit, characters } }),
            KnowledgeGapSuggestionNotFound: () =>
              errors.KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND(),
          });
        }

        context.log.set({
          qaEntry: {
            id: added.value.id,
            fromKnowledgeGapSuggestion: knowledgeGapSuggestionId,
          },
        });

        return toQaEntry(added.value);
      }),
    update: consoleOs.qaEntries.update
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const { qaEntryId, ...entry } = input;

        context.log.set({ qaEntry: { id: qaEntryId } });

        const edited = await editQaEntry(
          context.db,
          context.business.id,
          qaEntryId,
          entry
        );

        if (edited.isErr()) {
          throw edited.error.match({
            QaEntryNotFound: () => errors.QA_ENTRY_NOT_FOUND(),
            KnowledgeLimitReached: ({ limit, characters }) =>
              errors.KNOWLEDGE_LIMIT_REACHED({ data: { limit, characters } }),
          });
        }

        return toQaEntry(edited.value);
      }),
    remove: consoleOs.qaEntries.remove
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        context.log.set({ qaEntry: { id: input.qaEntryId } });

        const removed = await removeQaEntry(
          context.db,
          context.business.id,
          input.qaEntryId
        );

        if (removed.isErr()) {
          throw removed.error.match({
            QaEntryNotFound: () => errors.QA_ENTRY_NOT_FOUND(),
          });
        }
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
          { outcome: input.outcome, customerName: input.customerName },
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
            outcome: input.outcome,
            searched: input.customerName !== null,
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
    rateReply: consoleOs.conversations.rateReply
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        context.log.set({
          aiReply: {
            messageId: input.messageId,
            rating: input.rating,
            hasCorrection: input.correction !== null,
          },
        });

        const rated = await rateAiReply(
          context.db,
          context.business.id,
          context.businessAdmin.id,
          input
        );

        if (rated.isErr()) {
          throw rated.error.match({
            AiReplyNotFound: () => errors.AI_REPLY_NOT_FOUND(),
          });
        }

        return toAiReplyRating(rated.value);
      }),
  },
  tools: {
    list: consoleOs.tools.list
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const tools = await listTools(context.db, context.business.id);

        context.log.set({ tools: { count: tools.length } });

        return tools.map(toToolView);
      }),
    create: consoleOs.tools.create
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const registered = await registerTool(
          context.db,
          context.tools,
          context.business.id,
          input
        );

        if (registered.isErr()) {
          context.log.set({ tool: { refused: registered.error._tag } });

          throw registered.error.match({
            ToolNameTaken: () => errors.TOOL_NAME_TAKEN(),
            ToolEndpointNotAllowed: (error) =>
              errors.TOOL_ENDPOINT_NOT_ALLOWED({ message: error.message }),
            ToolCredentialsUnavailable: () =>
              errors.TOOL_CREDENTIALS_UNAVAILABLE(),
          });
        }

        context.log.set({
          tool: {
            id: registered.value.id,
            riskLevel: registered.value.riskLevel,
            secretHeaders: registered.value.credentialHeaderNames.length,
          },
        });

        return toToolView(registered.value);
      }),
    update: consoleOs.tools.update
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const { toolId, ...edit } = input;

        const edited = await editTool(
          context.db,
          context.tools,
          context.business.id,
          toolId,
          edit
        );

        if (edited.isErr()) {
          context.log.set({ tool: { id: toolId, refused: edited.error._tag } });

          throw edited.error.match({
            ToolNotFound: () => errors.TOOL_NOT_FOUND(),
            ToolNameTaken: () => errors.TOOL_NAME_TAKEN(),
            ToolEndpointNotAllowed: (error) =>
              errors.TOOL_ENDPOINT_NOT_ALLOWED({ message: error.message }),
            ToolCredentialsUnavailable: () =>
              errors.TOOL_CREDENTIALS_UNAVAILABLE(),
          });
        }

        context.log.set({
          tool: {
            id: edited.value.id,
            riskLevel: edited.value.riskLevel,
            secretHeaders: edited.value.credentialHeaderNames.length,
            secretHeadersChange: edit.secretHeaders.action,
          },
        });

        return toToolView(edited.value);
      }),
    delete: consoleOs.tools.delete
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const removed = await removeTool(
          context.db,
          context.business.id,
          input.toolId
        );

        if (removed.isErr()) {
          throw removed.error.match({
            ToolNotFound: () => errors.TOOL_NOT_FOUND(),
          });
        }

        context.log.set({ tool: { id: removed.value, deleted: true } });
      }),
  },
  mcpServers: {
    list: consoleOs.mcpServers.list
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        const servers = await listMcpServers(context.db, context.business.id);

        context.log.set({ mcpServers: { count: servers.length } });

        return servers.map(toMcpServerView);
      }),
    add: consoleOs.mcpServers.add
      .use(consoleBusiness)
      .handler(async ({ context, input, errors, signal }) => {
        const added = await addMcpServer(
          context.db,
          context.tools,
          context.business.id,
          input,
          signal ?? new AbortController().signal
        );

        if (added.isErr()) {
          context.log.set({ mcpServer: { refused: added.error._tag } });

          throw added.error.match({
            McpServerNameTaken: () => errors.MCP_SERVER_NAME_TAKEN(),
            McpServerUnreachable: (error) =>
              errors.MCP_SERVER_UNREACHABLE({ message: error.message }),
            ToolEndpointNotAllowed: (error) =>
              errors.ENDPOINT_NOT_ALLOWED({ message: error.message }),
            ToolCredentialsUnavailable: () => errors.CREDENTIALS_UNAVAILABLE(),
          });
        }

        const { server, sync } = added.value;

        context.log.set({
          mcpServer: {
            id: server.id,
            secretHeaders: server.credentialHeaderNames.length,
            added: sync.added.length,
            skipped: sync.skipped.length,
            unsupported: sync.unsupported.length,
          },
        });

        const listed = await findMcpServerWithTools(
          context.db,
          context.business.id,
          server.id
        );

        return {
          server: toMcpServerView(listed ?? { server, tools: [] }),
          sync,
        };
      }),
    refresh: consoleOs.mcpServers.refresh
      .use(consoleBusiness)
      .handler(async ({ context, input, errors, signal }) => {
        const synced = await syncMcpServer(
          context.db,
          context.tools,
          context.business.id,
          input.mcpServerId,
          signal ?? new AbortController().signal
        );

        if (synced.isErr()) {
          context.log.set({
            mcpServer: { id: input.mcpServerId, refused: synced.error._tag },
          });

          throw synced.error.match({
            McpServerNotFound: () => errors.MCP_SERVER_NOT_FOUND(),
            McpServerUnreachable: (error) =>
              errors.MCP_SERVER_UNREACHABLE({ message: error.message }),
          });
        }

        const listed = await findMcpServerWithTools(
          context.db,
          context.business.id,
          input.mcpServerId
        );

        if (listed === undefined) {
          throw errors.MCP_SERVER_NOT_FOUND();
        }

        context.log.set({
          mcpServer: {
            id: input.mcpServerId,
            added: synced.value.added.length,
            removed: synced.value.removed.length,
            skipped: synced.value.skipped.length,
          },
        });

        return { server: toMcpServerView(listed), sync: synced.value };
      }),
    configureTool: consoleOs.mcpServers.configureTool
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const configured = await configureMcpTool(
          context.db,
          context.business.id,
          input.toolId,
          {
            riskLevel: input.riskLevel,
            requiresVerifiedIdentity: input.requiresVerifiedIdentity,
          }
        );

        if (configured.isErr()) {
          context.log.set({ tool: { refused: configured.error._tag } });

          throw configured.error.match({
            McpToolNotFound: () => errors.TOOL_NOT_FOUND(),
            McpToolInputUnsupported: (error) =>
              errors.TOOL_INPUT_UNSUPPORTED({ message: error.message }),
          });
        }

        context.log.set({
          tool: { id: input.toolId, riskLevel: input.riskLevel },
        });

        return toMcpToolView(configured.value);
      }),
    remove: consoleOs.mcpServers.remove
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const removed = await removeMcpServer(
          context.db,
          context.business.id,
          input.mcpServerId
        );

        if (removed.isErr()) {
          throw removed.error.match({
            McpServerNotFound: () => errors.MCP_SERVER_NOT_FOUND(),
          });
        }

        context.log.set({ mcpServer: { id: removed.value, deleted: true } });
      }),
  },
  identityEndpoint: {
    get: consoleOs.identityEndpoint.get
      .use(consoleBusiness)
      .handler(({ context }) =>
        context.business.identityEndpoint === null
          ? null
          : {
              endpoint: context.business.identityEndpoint,
              credentialHeaderNames:
                context.business.identityCredentialHeaderNames,
            }
      ),
    replace: consoleOs.identityEndpoint.replace
      .use(consoleBusiness)
      .handler(async ({ context, input, errors }) => {
        const saved = await saveIdentityEndpoint(
          context.db,
          context.tools,
          context.business.id,
          input
        );

        if (saved.isErr()) {
          context.log.set({ identityEndpoint: { refused: saved.error._tag } });

          throw saved.error.match({
            ToolEndpointNotAllowed: (error) =>
              errors.ENDPOINT_NOT_ALLOWED({ message: error.message }),
            ToolCredentialsUnavailable: () => errors.CREDENTIALS_UNAVAILABLE(),
          });
        }

        context.log.set({
          identityEndpoint: { secretHeaders: input.secretHeaders.length },
        });

        return {
          endpoint: saved.value.endpoint,
          credentialHeaderNames: saved.value.credentialHeaderNames,
        };
      }),
    remove: consoleOs.identityEndpoint.remove
      .use(consoleBusiness)
      .handler(async ({ context }) => {
        await removeIdentityEndpoint(context.db, context.business.id);

        context.log.set({ identityEndpoint: { removed: true } });
      }),
  },
  metrics: {
    get: consoleOs.metrics.get
      .use(consoleBusiness)
      .handler(async ({ context, input }) => {
        context.log.set({ metrics: { days: input.days } });

        return await computeMetrics(
          context.db,
          context.business.id,
          metricsPeriod(input.days, new Date())
        );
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

        return {
          tickets: tickets.map(toQueuedTicket),
          unclaimedMinutes: context.business.ticketUnclaimedMinutes,
        };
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
