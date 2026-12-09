import { oc } from "@orpc/contract";
import { z } from "zod";

import { ticketNumberSchema } from "./operator-channel.ts";
import {
  handoffSummarySchema,
  ticketStatusSchema,
  ticketUrgencySchema,
} from "./outbox.ts";

export const conversationIdSchema = z.string().min(1).brand<"ConversationId">();

export const messageIdSchema = z.string().min(1).brand<"MessageId">();

const knowledgeDocumentSchema = z.object({
  title: z.string().min(1),
  body: z.string(),
  updatedAt: z.iso.datetime(),
});

const customerTextSchema = z.string().trim().min(1).max(1000);

const customerTextsSchema = z.object({
  delayNotice: customerTextSchema,
  aiUnavailableHandover: customerTextSchema,
});

const conversationOutcomeSchema = z.enum([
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
  sources: z.array(z.string().min(1)),
});

const conversationMessageSchema = z.discriminatedUnion("author", [
  z.object({ ...messageFields, author: z.literal("customer") }),
  z.object({
    ...messageFields,
    author: z.literal("ai"),
    agentRun: agentRunSchema,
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

const queuedTicketSchema = z.object({
  ticketNumber: ticketNumberSchema,
  status: ticketStatusSchema,
  urgency: ticketUrgencySchema,
  ownerName: z.string().min(1).nullable(),
  customerName: z.string().min(1),
  openedAt: z.iso.datetime(),
  conversationId: conversationIdSchema,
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

const consoleProcedure = oc.errors({ UNAUTHORIZED: { status: 401 } });

export const consoleProcedures = {
  knowledge: {
    get: consoleProcedure.output(knowledgeDocumentSchema),
    replace: consoleProcedure
      .input(z.object({ body: z.string().trim().min(1).max(200_000) }))
      .output(knowledgeDocumentSchema),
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
        })
      )
      .output(conversationPageSchema),
    get: consoleProcedure
      .errors({ CONVERSATION_NOT_FOUND: { status: 404 } })
      .input(z.object({ conversationId: conversationIdSchema }))
      .output(conversationSchema),
  },
  tickets: {
    queue: consoleProcedure.output(z.array(queuedTicketSchema)),
    get: consoleProcedure
      .errors({ TICKET_NOT_FOUND: { status: 404 } })
      .input(z.object({ ticketNumber: ticketNumberSchema }))
      .output(ticketSchema),
  },
};

export type KnowledgeDocument = z.infer<typeof knowledgeDocumentSchema>;

export type CustomerTexts = z.infer<typeof customerTextsSchema>;

export type ConversationSummary = z.infer<typeof conversationSummarySchema>;

export type ConversationPage = z.infer<typeof conversationPageSchema>;

export type Conversation = z.infer<typeof conversationSchema>;

export type ConversationMessage = z.infer<typeof conversationMessageSchema>;

export type QueuedTicket = z.infer<typeof queuedTicketSchema>;

export type Ticket = z.infer<typeof ticketSchema>;

export type InternalNote = z.infer<typeof internalNoteSchema>;
