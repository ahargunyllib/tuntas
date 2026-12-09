import {
  handoffSummarySchema,
  proposedActionSchema,
  ticketStatusSchema,
  ticketUrgencySchema,
} from "@tuntas/contracts";
import { z } from "zod";

const ticketIdSchema = z.string().min(1).brand<"TicketId">();

const ticketReference = {
  ticketId: ticketIdSchema,
  ticketNumber: z.string().min(1),
};

export const storedOutboxCommandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("send_message"),
    chatId: z.string().min(1),
    text: z.string().min(1),
  }),
  z.object({
    kind: z.literal("ask_for_rating"),
    chatId: z.string().min(1),
    conversationId: z.string().min(1),
    text: z.string().min(1),
  }),
  z.object({
    kind: z.literal("open_ticket"),
    ...ticketReference,
    customerName: z.string().min(1),
    urgency: ticketUrgencySchema,
    summary: handoffSummarySchema,
    previousTicketNumber: z.string().min(1).nullable().default(null),
    proposedAction: proposedActionSchema.nullable().default(null),
  }),
  z.object({
    kind: z.literal("post_to_ticket"),
    ticketId: ticketIdSchema,
    author: z.enum(["customer", "system"]),
    authorName: z.string().min(1),
    text: z.string().min(1),
  }),
  z.object({
    kind: z.literal("update_ticket"),
    ...ticketReference,
    status: ticketStatusSchema,
    ownerName: z.string().min(1).nullable(),
    approvalPending: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("change_ticket_urgency"),
    ticketId: ticketIdSchema,
    urgency: ticketUrgencySchema,
    changedBy: z.string().min(1),
  }),
  z.object({
    kind: z.literal("remind_unclaimed_ticket"),
    ...ticketReference,
    waitedMinutes: z.int().positive(),
  }),
]);

export type StoredOutboxCommand = z.infer<typeof storedOutboxCommandSchema>;
