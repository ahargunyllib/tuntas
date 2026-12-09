import { eventIterator } from "@orpc/contract";
import { z } from "zod";

import { channelProcedure } from "./channel.ts";
import { ticketNumberSchema, ticketUrgencySchema } from "./operator-channel.ts";

const commandIdSchema = z.string().min(1);

export const ticketStatusSchema = z.enum([
  "open",
  "in_progress",
  "waiting_on_customer",
  "resolved",
  "closed",
]);

export const aiHandoffSummarySchema = z.object({
  customerWants: z.string(),
  aiChecked: z.array(z.object({ finding: z.string(), source: z.string() })),
  escalationReason: z.string(),
  suggestedNextSteps: z.array(z.string()),
});

const jsonPrimitiveSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const handoffToolCallSchema = z.object({
  tool: z.string().min(1),
  input: z.record(z.string(), jsonPrimitiveSchema),
  outcome: z.enum(["succeeded", "failed"]),
  result: z.string(),
});

export const proposedActionSchema = z.object({
  tool: z.string().min(1),
  input: z.record(z.string(), jsonPrimitiveSchema),
});

export const handoffSummarySchema = aiHandoffSummarySchema.extend({
  urgencyReason: z.string().default(""),
  toolCalls: z.array(handoffToolCallSchema).default([]),
});

const sendMessageCommandSchema = z.object({
  commandId: commandIdSchema,
  kind: z.literal("send_message"),
  chatId: z.string().min(1),
  text: z.string().min(1),
});

const askForRatingCommandSchema = z.object({
  commandId: commandIdSchema,
  kind: z.literal("ask_for_rating"),
  chatId: z.string().min(1),
  conversationId: z.string().min(1),
  text: z.string().min(1),
});

const openTicketCommandSchema = z.object({
  commandId: commandIdSchema,
  kind: z.literal("open_ticket"),
  ticketNumber: ticketNumberSchema,
  customerName: z.string().min(1),
  urgency: ticketUrgencySchema,
  summary: handoffSummarySchema,
  previousTicketNumber: ticketNumberSchema.nullable().default(null),
  proposedAction: proposedActionSchema.nullable().default(null),
});

const postToTicketCommandSchema = z.object({
  commandId: commandIdSchema,
  kind: z.literal("post_to_ticket"),
  threadId: z.string().min(1),
  author: z.enum(["customer", "system"]),
  authorName: z.string().min(1),
  text: z.string().min(1),
});

const updateTicketCommandSchema = z.object({
  commandId: commandIdSchema,
  kind: z.literal("update_ticket"),
  threadId: z.string().min(1),
  ticketNumber: ticketNumberSchema,
  status: ticketStatusSchema,
  ownerName: z.string().min(1).nullable(),
  approvalPending: z.boolean().default(false),
});

const changeTicketUrgencyCommandSchema = z.object({
  commandId: commandIdSchema,
  kind: z.literal("change_ticket_urgency"),
  threadId: z.string().min(1),
  urgency: ticketUrgencySchema,
  changedBy: z.string().min(1),
});

const remindUnclaimedTicketCommandSchema = z.object({
  commandId: commandIdSchema,
  kind: z.literal("remind_unclaimed_ticket"),
  threadId: z.string().min(1),
  ticketNumber: ticketNumberSchema,
  waitedMinutes: z.int().positive(),
});

export const outboxCommandSchema = z.discriminatedUnion("kind", [
  sendMessageCommandSchema,
  askForRatingCommandSchema,
  openTicketCommandSchema,
  postToTicketCommandSchema,
  updateTicketCommandSchema,
  changeTicketUrgencyCommandSchema,
  remindUnclaimedTicketCommandSchema,
]);

export type OutboxCommand = z.infer<typeof outboxCommandSchema>;

const ackOutcomeSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), externalId: z.string().min(1).optional() }),
  z.object({
    ok: z.literal(false),
    retryable: z.boolean(),
    error: z.string().min(1),
  }),
]);

export const outbox = {
  stream: channelProcedure.output(eventIterator(outboxCommandSchema)),
  ack: channelProcedure
    .errors({
      COMMAND_NOT_IN_FLIGHT: { status: 409 },
    })
    .input(
      z.object({
        commandId: commandIdSchema.brand<"OutboxCommandId">(),
        outcome: ackOutcomeSchema,
      })
    )
    .output(z.object({})),
};
