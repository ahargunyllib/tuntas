import { customAlphabet } from "nanoid";
import { z } from "zod";

const ID_PREFIXES = {
  agentRun: "run",
  business: "biz",
  channelConnection: "chn",
  customer: "cus",
  conversation: "cnv",
  message: "msg",
  operator: "opr",
  ticket: "tkt",
  internalNote: "note",
  outboxCommand: "obx",
  event: "evt",
  knowledgeDocument: "kdoc",
  qaEntry: "qa",
  knowledgeCheck: "kchk",
  knowledgeWarning: "kwarn",
  knowledgeGapRun: "kgap",
  knowledgeGapSuggestion: "kgsug",
  tool: "tool",
  toolCall: "tcall",
  approval: "apv",
  mcpServer: "mcp",
  aiReplyRating: "rate",
} as const;

export type IdKind = keyof typeof ID_PREFIXES;

export type IdOf<Kind extends IdKind> = string &
  z.$brand<`${Capitalize<Kind>}Id`>;

export type AgentRunId = IdOf<"agentRun">;

export type BusinessId = IdOf<"business">;

export type ChannelConnectionId = IdOf<"channelConnection">;

export type CustomerId = IdOf<"customer">;

export type ConversationId = IdOf<"conversation">;

export type MessageId = IdOf<"message">;

export type OperatorId = IdOf<"operator">;

export type TicketId = IdOf<"ticket">;

export type InternalNoteId = IdOf<"internalNote">;

export type OutboxCommandId = IdOf<"outboxCommand">;

export type EventId = IdOf<"event">;

export type KnowledgeDocumentId = IdOf<"knowledgeDocument">;

export type QaEntryId = IdOf<"qaEntry">;

export type KnowledgeCheckId = IdOf<"knowledgeCheck">;

export type KnowledgeWarningId = IdOf<"knowledgeWarning">;

export type KnowledgeGapRunId = IdOf<"knowledgeGapRun">;

export type KnowledgeGapSuggestionId = IdOf<"knowledgeGapSuggestion">;

export type ToolId = IdOf<"tool">;

export type ToolCallId = IdOf<"toolCall">;

export type ApprovalId = IdOf<"approval">;

export type McpServerId = IdOf<"mcpServer">;

type IdSchemas = { [Kind in IdKind]: z.core.$ZodType<IdOf<Kind>> };

const idSchemas: IdSchemas = {
  agentRun: z.string().brand<"AgentRunId">(),
  business: z.string().brand<"BusinessId">(),
  channelConnection: z.string().brand<"ChannelConnectionId">(),
  customer: z.string().brand<"CustomerId">(),
  conversation: z.string().brand<"ConversationId">(),
  message: z.string().brand<"MessageId">(),
  operator: z.string().brand<"OperatorId">(),
  ticket: z.string().brand<"TicketId">(),
  internalNote: z.string().brand<"InternalNoteId">(),
  outboxCommand: z.string().brand<"OutboxCommandId">(),
  event: z.string().brand<"EventId">(),
  knowledgeDocument: z.string().brand<"KnowledgeDocumentId">(),
  qaEntry: z.string().brand<"QaEntryId">(),
  knowledgeCheck: z.string().brand<"KnowledgeCheckId">(),
  knowledgeWarning: z.string().brand<"KnowledgeWarningId">(),
  knowledgeGapRun: z.string().brand<"KnowledgeGapRunId">(),
  knowledgeGapSuggestion: z.string().brand<"KnowledgeGapSuggestionId">(),
  tool: z.string().brand<"ToolId">(),
  toolCall: z.string().brand<"ToolCallId">(),
  approval: z.string().brand<"ApprovalId">(),
  mcpServer: z.string().brand<"McpServerId">(),
  aiReplyRating: z.string().brand<"AiReplyRatingId">(),
};

const ALPHANUMERIC =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const nanoid = customAlphabet(ALPHANUMERIC, 21);

export const createId = <Kind extends IdKind>(kind: Kind): IdOf<Kind> =>
  z.parse(idSchemas[kind], `${ID_PREFIXES[kind]}_${nanoid()}`);

export const parseId = <Kind extends IdKind>(
  kind: Kind,
  value: string
): IdOf<Kind> =>
  z.parse(
    idSchemas[kind],
    z.string().startsWith(`${ID_PREFIXES[kind]}_`).parse(value)
  );
