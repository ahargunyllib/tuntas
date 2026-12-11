import { oc } from "@orpc/contract";
import { z } from "zod";

import { ticketNumberSchema, ticketUrgencySchema } from "./operator-channel.ts";
import { handoffSummarySchema, ticketStatusSchema } from "./outbox.ts";

export const conversationIdSchema = z.string().min(1).brand<"ConversationId">();

export const messageIdSchema = z.string().min(1).brand<"MessageId">();

export const knowledgeDocumentIdSchema = z
  .string()
  .min(1)
  .brand<"KnowledgeDocumentId">();

const knowledgeOriginSchema = z.enum(["manual", "url", "upload", "onboarding"]);

const onboardingAnswerSchema = z.string().trim().max(2000).optional();

const onboardingAnswersSchema = z.object({
  openingHours: onboardingAnswerSchema,
  contact: onboardingAnswerSchema,
  returnsAndCancellations: onboardingAnswerSchema,
  delivery: onboardingAnswerSchema,
  payment: onboardingAnswerSchema,
});

const newOnboardingAnswersSchema = onboardingAnswersSchema.refine(
  (answers) =>
    Object.values(answers).some(
      (answer) => answer !== undefined && answer.length > 0
    ),
  "Answer at least one question"
);

export const MAX_KNOWLEDGE_UPLOAD_BYTES = 5 * 1024 * 1024;

const knowledgeDocumentSummarySchema = z.object({
  knowledgeDocumentId: knowledgeDocumentIdSchema,
  title: z.string().min(1),
  origin: knowledgeOriginSchema,
  sourceUrl: z.url().nullable(),
  fileName: z.string().min(1).nullable(),
  characters: z.int().nonnegative(),
  sections: z.array(z.string().min(1)),
  updatedAt: z.iso.datetime(),
});

const knowledgeDocumentSchema = knowledgeDocumentSummarySchema.extend({
  body: z.string(),
});

export const qaEntryIdSchema = z.string().min(1).brand<"QaEntryId">();

const qaEntryInputSchema = z.object({
  question: z.string().trim().min(1).max(500),
  answer: z.string().trim().min(1).max(2000),
});

const qaEntrySchema = qaEntryInputSchema.extend({
  qaEntryId: qaEntryIdSchema,
  updatedAt: z.iso.datetime(),
});

export const knowledgeWarningIdSchema = z
  .string()
  .min(1)
  .brand<"KnowledgeWarningId">();

const knowledgeWarningSourceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("knowledge_document"),
    knowledgeDocumentId: knowledgeDocumentIdSchema,
    title: z.string().min(1),
  }),
  z.object({
    kind: z.literal("qa_entry"),
    qaEntryId: qaEntryIdSchema,
    question: z.string().min(1),
  }),
]);

const knowledgeWarningSchema = z.object({
  knowledgeWarningId: knowledgeWarningIdSchema,
  kind: z.enum(["conflict", "outdated", "unclear"]),
  sources: z.array(knowledgeWarningSourceSchema).min(1),
  passage: z.string().min(1),
  reason: z.string().min(1),
  createdAt: z.iso.datetime(),
});

const knowledgeCheckSchema = z.object({
  status: z.enum(["pending", "running", "succeeded", "failed"]),
  finishedAt: z.iso.datetime().nullable(),
});

export const knowledgeGapSuggestionIdSchema = z
  .string()
  .min(1)
  .brand<"KnowledgeGapSuggestionId">();

const knowledgeGapSuggestionSchema = z.object({
  knowledgeGapSuggestionId: knowledgeGapSuggestionIdSchema,
  question: z.string().min(1),
  customersWanted: z.string().min(1),
  suggestedAt: z.iso.datetime(),
  tickets: z
    .array(
      z.object({
        ticketNumber: ticketNumberSchema,
        openedAt: z.iso.datetime(),
      })
    )
    .min(1),
  operatorReplies: z.array(
    z.object({
      ticketNumber: ticketNumberSchema,
      body: z.string(),
      sentAt: z.iso.datetime(),
    })
  ),
});

const knowledgeGapsSchema = z.object({
  run: z
    .object({
      status: z.enum(["running", "succeeded", "failed"]),
      startedAt: z.iso.datetime(),
      finishedAt: z.iso.datetime().nullable(),
    })
    .nullable(),
  suggestions: z.array(knowledgeGapSuggestionSchema),
});

const knowledgeSchema = z.object({
  documents: z.array(knowledgeDocumentSummarySchema),
  qaEntries: z.array(qaEntrySchema),
  characters: z.int().nonnegative(),
  limit: z.int().positive(),
  check: knowledgeCheckSchema.nullable(),
  warnings: z.array(knowledgeWarningSchema),
});

const knowledgeDocumentInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(100_000),
});

const knowledgeLimitReachedError = {
  status: 409,
  data: z.object({
    limit: z.int().positive(),
    characters: z.int().nonnegative(),
  }),
} as const;

const knowledgeImportErrors = {
  KNOWLEDGE_SOURCE_UNSUPPORTED: { status: 415 },
  KNOWLEDGE_SOURCE_EMPTY: { status: 422 },
  KNOWLEDGE_LIMIT_REACHED: knowledgeLimitReachedError,
} as const;

const agentRunSourceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("knowledge_document"),
    knowledgeDocumentId: knowledgeDocumentIdSchema,
    title: z.string().min(1),
    section: z.string().min(1).nullable(),
  }),
  z.object({
    kind: z.literal("qa_entry"),
    qaEntryId: qaEntryIdSchema,
    question: z.string().min(1),
  }),
]);

const customerTextSchema = z.string().trim().min(1).max(1000);

const customerTextsSchema = z.object({
  delayNotice: customerTextSchema,
  aiUnavailableHandover: customerTextSchema,
});

export const conversationOutcomeSchema = z.enum([
  "ai_answered",
  "escalated",
  "abandoned",
]);

const conversationSummarySchema = z.object({
  conversationId: conversationIdSchema,
  customerName: z.string().min(1),
  channel: z.enum(["telegram"]),
  outcome: conversationOutcomeSchema.nullable(),
  messageCount: z.int().nonnegative(),
  startedAt: z.iso.datetime(),
  lastMessageAt: z.iso.datetime(),
  ticketNumber: ticketNumberSchema.nullable(),
});

const conversationCursorSchema = z.object({
  lastMessageAt: z.iso.datetime(),
  conversationId: conversationIdSchema,
});

const conversationPageSchema = z.object({
  conversations: z.array(conversationSummarySchema),
  nextCursor: conversationCursorSchema.nullable(),
});

const messageFields = {
  messageId: messageIdSchema,
  body: z.string().min(1),
  sentAt: z.iso.datetime(),
};

const agentRunSchema = z.object({
  decision: z.enum(["reply", "escalate"]),
  sources: z.array(agentRunSourceSchema),
});

const aiReplyRatingSchema = z.object({
  rating: z.enum(["good", "bad"]),
  correction: z.string().min(1).nullable(),
  ratedAt: z.iso.datetime(),
});

const conversationMessageSchema = z.discriminatedUnion("author", [
  z.object({ ...messageFields, author: z.literal("customer") }),
  z.object({
    ...messageFields,
    author: z.literal("ai"),
    agentRun: agentRunSchema,
    rating: aiReplyRatingSchema.nullable(),
  }),
  z.object({
    ...messageFields,
    author: z.literal("operator"),
    operatorName: z.string().min(1),
  }),
  z.object({ ...messageFields, author: z.literal("system") }),
]);

const conversationSchema = conversationSummarySchema.extend({
  messages: z.array(conversationMessageSchema),
});

const escalationCategorySchema = z.enum([
  "missing_knowledge",
  "needs_action",
  "asked_for_person",
  "suspicious_request",
  "ai_unavailable",
]);

const queuedTicketSchema = z.object({
  ticketNumber: ticketNumberSchema,
  status: ticketStatusSchema,
  urgency: ticketUrgencySchema,
  ownerName: z.string().min(1).nullable(),
  customerName: z.string().min(1),
  escalationCategory: escalationCategorySchema.nullable(),
  approvalPending: z.boolean(),
  openedAt: z.iso.datetime(),
  queuedAt: z.iso.datetime(),
  conversationId: conversationIdSchema,
});

const queueSchema = z.object({
  tickets: z.array(queuedTicketSchema),
  unclaimedMinutes: z.int().positive(),
});

const internalNoteSchema = z.object({
  internalNoteId: z.string().min(1),
  operatorName: z.string().min(1),
  body: z.string().min(1),
  writtenAt: z.iso.datetime(),
});

const ticketSchema = queuedTicketSchema.extend({
  previousTicketNumber: ticketNumberSchema.nullable(),
  handoffSummary: handoffSummarySchema,
  internalNotes: z.array(internalNoteSchema),
});

export const TOOL_RISK_LEVELS = [
  "read",
  "safe_write",
  "needs_approval",
] as const;

export const toolIdSchema = z.string().min(1).brand<"ToolId">();

const toolFieldSchema = z.object({
  type: z.enum(["string", "number", "integer", "boolean"]),
  description: z.string().trim().min(1).max(500).optional(),
  enum: z.array(z.string().min(1)).min(1).optional(),
});

export const toolInputSchemaSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(
      z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/u),
      toolFieldSchema
    ),
    required: z.array(z.string()).default([]),
  })
  .refine(
    ({ properties, required }) =>
      required.every((field) => field in properties),
    "Every required field must be a property"
  );

const RESERVED_HEADERS = new Set([
  "content-length",
  "content-type",
  "host",
  "idempotency-key",
  "tuntas-customer-ref",
]);

const secretHeaderSchema = z.object({
  name: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,64}$/u)
    .refine(
      (name) => !RESERVED_HEADERS.has(name.toLowerCase()),
      "Tuntas sets this header itself"
    ),
  value: z.string().min(1).max(4096),
});

const toolSchema = z.object({
  toolId: toolIdSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: toolInputSchemaSchema,
  endpoint: z.url(),
  riskLevel: z.enum(TOOL_RISK_LEVELS),
  requiresVerifiedIdentity: z.boolean(),
  credentialHeaderNames: z.array(z.string()),
  offeredTo: z.enum(["every_customer", "verified_customers"]),
  createdAt: z.iso.datetime(),
});

const newToolSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/u),
  description: z.string().trim().min(1).max(1000),
  inputSchema: toolInputSchemaSchema,
  endpoint: z.url({ protocol: /^https?$/u }),
  riskLevel: z.enum(TOOL_RISK_LEVELS),
  requiresVerifiedIdentity: z.boolean().default(false),
  secretHeaders: z.array(secretHeaderSchema).max(10).default([]),
});

const secretHeadersChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("keep") }),
  z.object({
    action: z.literal("replace"),
    secretHeaders: z.array(secretHeaderSchema).max(10),
  }),
]);

const toolEditSchema = newToolSchema.omit({ secretHeaders: true }).extend({
  toolId: toolIdSchema,
  secretHeaders: secretHeadersChangeSchema,
});

const identityEndpointSchema = z.object({
  endpoint: z.url(),
  credentialHeaderNames: z.array(z.string()),
});

const newIdentityEndpointSchema = z.object({
  endpoint: z.url({ protocol: /^https?$/u }),
  secretHeaders: z.array(secretHeaderSchema).max(10).default([]),
});

export const mcpServerIdSchema = z.string().min(1).brand<"McpServerId">();

const mcpToolSchema = z.object({
  toolId: toolIdSchema,
  name: z.string().min(1),
  description: z.string(),
  inputSchema: toolInputSchemaSchema.nullable(),
  riskLevel: z.enum(TOOL_RISK_LEVELS).nullable(),
  requiresVerifiedIdentity: z.boolean(),
  offeredTo: z.enum(["every_customer", "verified_customers"]).nullable(),
});

const mcpServerSchema = z.object({
  mcpServerId: mcpServerIdSchema,
  name: z.string().min(1),
  url: z.url(),
  credentialHeaderNames: z.array(z.string()),
  syncedAt: z.iso.datetime().nullable(),
  tools: z.array(mcpToolSchema),
});

const skippedMcpToolSchema = z.object({
  name: z.string(),
  reason: z.enum(["name_taken", "invalid_name"]),
});

const mcpSyncSchema = z.object({
  added: z.array(z.string()),
  updated: z.array(z.string()),
  removed: z.array(z.string()),
  skipped: z.array(skippedMcpToolSchema),
  unsupported: z.array(z.string()),
});

const syncedMcpServerSchema = z.object({
  server: mcpServerSchema,
  sync: mcpSyncSchema,
});

const newMcpServerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  url: z.url({ protocol: /^https?$/u }),
  secretHeaders: z.array(secretHeaderSchema).max(10).default([]),
});

const mcpToolRulesSchema = z.object({
  toolId: toolIdSchema,
  riskLevel: z.enum(TOOL_RISK_LEVELS).nullable(),
  requiresVerifiedIdentity: z.boolean().default(false),
});

const consoleProcedure = oc.errors({ UNAUTHORIZED: { status: 401 } });

export const METRICS_PERIOD_DAYS = [7, 30, 90] as const;

const countSchema = z.int().nonnegative();

const shareSchema = z.number().min(0).max(1).nullable();

const metricsSchema = z.object({
  period: z.object({ from: z.iso.datetime(), to: z.iso.datetime() }),
  conversations: z.object({
    aiAnswered: countSchema,
    escalated: countSchema,
    abandoned: countSchema,
    aiAnsweredShare: shareSchema,
  }),
  tickets: z.object({
    opened: countSchema,
    reopened: countSchema,
    medianMinutesToClaim: z.number().nonnegative().nullable(),
  }),
  approvals: z.object({ approved: countSchema, rejected: countSchema }),
  customerRatings: z.object({
    asked: countSchema,
    answered: countSchema,
    responseRate: shareSchema,
    averageScore: z.number().min(1).max(5).nullable(),
  }),
  aiReplyRatings: z.object({ good: countSchema, bad: countSchema }),
});

export const consoleProcedures = {
  knowledge: {
    list: consoleProcedure.output(knowledgeSchema),
    get: consoleProcedure
      .errors({ KNOWLEDGE_DOCUMENT_NOT_FOUND: { status: 404 } })
      .input(z.object({ knowledgeDocumentId: knowledgeDocumentIdSchema }))
      .output(knowledgeDocumentSchema),
    create: consoleProcedure
      .errors({ KNOWLEDGE_LIMIT_REACHED: knowledgeLimitReachedError })
      .input(knowledgeDocumentInputSchema)
      .output(knowledgeDocumentSchema),
    update: consoleProcedure
      .errors({
        KNOWLEDGE_DOCUMENT_NOT_FOUND: { status: 404 },
        KNOWLEDGE_LIMIT_REACHED: knowledgeLimitReachedError,
      })
      .input(
        knowledgeDocumentInputSchema.extend({
          knowledgeDocumentId: knowledgeDocumentIdSchema,
        })
      )
      .output(knowledgeDocumentSchema),
    remove: consoleProcedure
      .errors({ KNOWLEDGE_DOCUMENT_NOT_FOUND: { status: 404 } })
      .input(z.object({ knowledgeDocumentId: knowledgeDocumentIdSchema })),
    importUrl: consoleProcedure
      .errors({
        ...knowledgeImportErrors,
        KNOWLEDGE_SOURCE_NOT_ALLOWED: { status: 400 },
        KNOWLEDGE_SOURCE_UNREACHABLE: { status: 502 },
      })
      .input(z.object({ url: z.url({ protocol: /^https?$/u }) }))
      .output(knowledgeDocumentSchema),
    upload: consoleProcedure
      .errors(knowledgeImportErrors)
      .input(z.object({ file: z.file().max(MAX_KNOWLEDGE_UPLOAD_BYTES) }))
      .output(knowledgeDocumentSchema),
    dismissWarning: consoleProcedure
      .errors({ KNOWLEDGE_WARNING_NOT_FOUND: { status: 404 } })
      .input(z.object({ knowledgeWarningId: knowledgeWarningIdSchema })),
  },
  onboarding: {
    get: consoleProcedure.output(
      z.object({
        answers: onboardingAnswersSchema,
        knowledgeDocumentId: knowledgeDocumentIdSchema.nullable(),
      })
    ),
    save: consoleProcedure
      .errors({ KNOWLEDGE_LIMIT_REACHED: knowledgeLimitReachedError })
      .input(newOnboardingAnswersSchema)
      .output(knowledgeDocumentSchema),
  },
  qaEntries: {
    create: consoleProcedure
      .errors({
        KNOWLEDGE_LIMIT_REACHED: knowledgeLimitReachedError,
        KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND: { status: 404 },
      })
      .input(
        qaEntryInputSchema.extend({
          knowledgeGapSuggestionId: knowledgeGapSuggestionIdSchema
            .nullable()
            .default(null),
        })
      )
      .output(qaEntrySchema),
    update: consoleProcedure
      .errors({
        QA_ENTRY_NOT_FOUND: { status: 404 },
        KNOWLEDGE_LIMIT_REACHED: knowledgeLimitReachedError,
      })
      .input(qaEntryInputSchema.extend({ qaEntryId: qaEntryIdSchema }))
      .output(qaEntrySchema),
    remove: consoleProcedure
      .errors({ QA_ENTRY_NOT_FOUND: { status: 404 } })
      .input(z.object({ qaEntryId: qaEntryIdSchema })),
  },
  knowledgeGaps: {
    list: consoleProcedure.output(knowledgeGapsSchema),
    find: consoleProcedure
      .errors({
        AI_UNAVAILABLE: { status: 503 },
        KNOWLEDGE_GAPS_RUNNING: { status: 409 },
        KNOWLEDGE_GAPS_FAILED: { status: 502 },
      })
      .output(z.object({ outcome: z.enum(["grouped", "nothing_new"]) })),
    dismiss: consoleProcedure
      .errors({ KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND: { status: 404 } })
      .input(
        z.object({ knowledgeGapSuggestionId: knowledgeGapSuggestionIdSchema })
      ),
  },
  customerTexts: {
    get: consoleProcedure.output(customerTextsSchema),
    replace: consoleProcedure
      .input(customerTextsSchema)
      .output(customerTextsSchema),
  },
  conversations: {
    list: consoleProcedure
      .input(
        z.object({
          cursor: conversationCursorSchema.nullable().default(null),
          pageSize: z.int().min(1).max(100).default(50),
          outcome: conversationOutcomeSchema.nullable().default(null),
          customerName: z
            .string()
            .trim()
            .min(1)
            .max(100)
            .nullable()
            .default(null),
        })
      )
      .output(conversationPageSchema),
    get: consoleProcedure
      .errors({ CONVERSATION_NOT_FOUND: { status: 404 } })
      .input(z.object({ conversationId: conversationIdSchema }))
      .output(conversationSchema),
    rateReply: consoleProcedure
      .errors({ AI_REPLY_NOT_FOUND: { status: 404 } })
      .input(
        z.object({
          messageId: messageIdSchema,
          rating: aiReplyRatingSchema.shape.rating,
          correction: z
            .string()
            .trim()
            .min(1)
            .max(2000)
            .nullable()
            .default(null),
        })
      )
      .output(aiReplyRatingSchema),
  },
  tools: {
    list: consoleProcedure.output(z.array(toolSchema)),
    create: consoleProcedure
      .errors({
        TOOL_NAME_TAKEN: { status: 409 },
        TOOL_ENDPOINT_NOT_ALLOWED: { status: 400 },
        TOOL_CREDENTIALS_UNAVAILABLE: { status: 503 },
      })
      .input(newToolSchema)
      .output(toolSchema),
    update: consoleProcedure
      .errors({
        TOOL_NOT_FOUND: { status: 404 },
        TOOL_NAME_TAKEN: { status: 409 },
        TOOL_ENDPOINT_NOT_ALLOWED: { status: 400 },
        TOOL_CREDENTIALS_UNAVAILABLE: { status: 503 },
      })
      .input(toolEditSchema)
      .output(toolSchema),
    delete: consoleProcedure
      .errors({ TOOL_NOT_FOUND: { status: 404 } })
      .input(z.object({ toolId: toolIdSchema })),
  },
  mcpServers: {
    list: consoleProcedure.output(z.array(mcpServerSchema)),
    add: consoleProcedure
      .errors({
        MCP_SERVER_NAME_TAKEN: { status: 409 },
        MCP_SERVER_UNREACHABLE: { status: 502 },
        ENDPOINT_NOT_ALLOWED: { status: 400 },
        CREDENTIALS_UNAVAILABLE: { status: 503 },
      })
      .input(newMcpServerSchema)
      .output(syncedMcpServerSchema),
    refresh: consoleProcedure
      .errors({
        MCP_SERVER_NOT_FOUND: { status: 404 },
        MCP_SERVER_UNREACHABLE: { status: 502 },
      })
      .input(z.object({ mcpServerId: mcpServerIdSchema }))
      .output(syncedMcpServerSchema),
    configureTool: consoleProcedure
      .errors({
        TOOL_NOT_FOUND: { status: 404 },
        TOOL_INPUT_UNSUPPORTED: { status: 400 },
      })
      .input(mcpToolRulesSchema)
      .output(mcpToolSchema),
    remove: consoleProcedure
      .errors({ MCP_SERVER_NOT_FOUND: { status: 404 } })
      .input(z.object({ mcpServerId: mcpServerIdSchema })),
  },
  identityEndpoint: {
    get: consoleProcedure.output(identityEndpointSchema.nullable()),
    replace: consoleProcedure
      .errors({
        ENDPOINT_NOT_ALLOWED: { status: 400 },
        CREDENTIALS_UNAVAILABLE: { status: 503 },
      })
      .input(newIdentityEndpointSchema)
      .output(identityEndpointSchema),
    remove: consoleProcedure,
  },
  metrics: {
    get: consoleProcedure
      .input(
        z.object({
          days: z
            .union(METRICS_PERIOD_DAYS.map((days) => z.literal(days)))
            .default(7),
        })
      )
      .output(metricsSchema),
  },
  tickets: {
    queue: consoleProcedure.output(queueSchema),
    get: consoleProcedure
      .errors({ TICKET_NOT_FOUND: { status: 404 } })
      .input(z.object({ ticketNumber: ticketNumberSchema }))
      .output(ticketSchema),
  },
};

export type AiReplyRating = z.infer<typeof aiReplyRatingSchema>;

export type Knowledge = z.infer<typeof knowledgeSchema>;

export type Metrics = z.infer<typeof metricsSchema>;

export type MetricsPeriodDays = (typeof METRICS_PERIOD_DAYS)[number];

export type KnowledgeDocumentSummary = z.infer<
  typeof knowledgeDocumentSummarySchema
>;

export type KnowledgeDocument = z.infer<typeof knowledgeDocumentSchema>;

export type KnowledgeDocumentInput = z.infer<
  typeof knowledgeDocumentInputSchema
>;

export type AgentRunSource = z.infer<typeof agentRunSourceSchema>;

export type KnowledgeWarning = z.infer<typeof knowledgeWarningSchema>;

export type KnowledgeWarningSource = z.infer<
  typeof knowledgeWarningSourceSchema
>;

export type KnowledgeCheck = z.infer<typeof knowledgeCheckSchema>;

export type KnowledgeGaps = z.infer<typeof knowledgeGapsSchema>;

export type KnowledgeGapSuggestion = z.infer<
  typeof knowledgeGapSuggestionSchema
>;

export type QaEntry = z.infer<typeof qaEntrySchema>;

export type OnboardingAnswers = z.infer<typeof onboardingAnswersSchema>;

export type QaEntryInput = z.infer<typeof qaEntryInputSchema>;

export type CustomerTexts = z.infer<typeof customerTextsSchema>;

export type ConversationOutcome = z.infer<typeof conversationOutcomeSchema>;

export type ConversationSummary = z.infer<typeof conversationSummarySchema>;

export type ConversationPage = z.infer<typeof conversationPageSchema>;

export type Conversation = z.infer<typeof conversationSchema>;

export type ConversationMessage = z.infer<typeof conversationMessageSchema>;

export type QueuedTicket = z.infer<typeof queuedTicketSchema>;

export type Ticket = z.infer<typeof ticketSchema>;

export type InternalNote = z.infer<typeof internalNoteSchema>;

export type Tool = z.infer<typeof toolSchema>;

export type ToolInputSchema = z.infer<typeof toolInputSchemaSchema>;

export type NewTool = z.input<typeof newToolSchema>;

export type ToolEdit = z.input<typeof toolEditSchema>;

export type McpServer = z.infer<typeof mcpServerSchema>;

export type McpTool = z.infer<typeof mcpToolSchema>;

export type McpSync = z.infer<typeof mcpSyncSchema>;

export type NewMcpServer = z.input<typeof newMcpServerSchema>;

export type IdentityEndpoint = z.infer<typeof identityEndpointSchema>;

export type NewIdentityEndpoint = z.input<typeof newIdentityEndpointSchema>;
