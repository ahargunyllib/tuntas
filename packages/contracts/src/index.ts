import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import { consoleProcedures } from "./console.ts";
import { customerChannel } from "./customer-channel.ts";
import { operatorChannel } from "./operator-channel.ts";
import { outbox } from "./outbox.ts";
import { signIn } from "./sign-in.ts";

export {
  conversationIdSchema,
  conversationOutcomeSchema,
  knowledgeDocumentIdSchema,
  knowledgeGapSuggestionIdSchema,
  knowledgeWarningIdSchema,
  MAX_KNOWLEDGE_UPLOAD_BYTES,
  METRICS_PERIOD_DAYS,
  mcpServerIdSchema,
  messageIdSchema,
  qaEntryIdSchema,
  TOOL_RISK_LEVELS,
  toolIdSchema,
  toolInputSchemaSchema,
} from "./console.ts";

export {
  aiHandoffSummarySchema,
  handoffSummarySchema,
  outboxCommandSchema,
  proposedActionSchema,
  ticketStatusSchema,
} from "./outbox.ts";

export { customerRatingScoreSchema } from "./customer-channel.ts";

export { ticketUrgencySchema } from "./operator-channel.ts";

export type {
  AgentRunSource,
  AiReplyRating,
  Conversation,
  ConversationOutcome,
  ConversationMessage,
  ConversationPage,
  ConversationSummary,
  Metrics,
  MetricsPeriodDays,
  CustomerTexts,
  IdentityEndpoint,
  InternalNote,
  Knowledge,
  KnowledgeDocument,
  KnowledgeDocumentInput,
  KnowledgeDocumentSummary,
  KnowledgeCheck,
  KnowledgeGaps,
  KnowledgeGapSuggestion,
  KnowledgeWarning,
  KnowledgeWarningSource,
  McpServer,
  McpSync,
  McpTool,
  NewIdentityEndpoint,
  NewMcpServer,
  NewTool,
  OnboardingAnswers,
  QaEntry,
  QaEntryInput,
  QueuedTicket,
  Ticket,
  Tool,
  ToolEdit,
  ToolInputSchema,
} from "./console.ts";

export type {
  ApprovalDecision,
  OperatorMove,
  TicketUrgency,
} from "./operator-channel.ts";

export type { OutboxCommand } from "./outbox.ts";

export type { BusinessAdmin, SignInStatus } from "./sign-in.ts";

export const contract = {
  system: {
    ping: oc
      .input(z.object({ from: z.string().min(1) }))
      .output(z.object({ ok: z.literal(true), serverTime: z.iso.datetime() })),
  },
  customerChannel,
  operatorChannel,
  outbox,
  signIn,
  console: consoleProcedures,
};

export type Contract = typeof contract;

export type ServerClient = ContractRouterClient<Contract>;
