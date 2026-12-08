import { handoffSummarySchema, ticketUrgencySchema } from "@tuntas/contracts";
import { z } from "zod";

const escalationHandoffSchema = handoffSummarySchema.extend({
  urgency: ticketUrgencySchema,
});

export const modelDecisionSchema = z.object({
  action: z
    .enum(["reply", "escalate"])
    .describe(
      "reply when the knowledge document answers every new customer message; escalate otherwise"
    ),
  message: z
    .string()
    .describe(
      "What the customer reads: the answer for reply, or a short note that a person will take over for escalate. Write in the customer's language."
    ),
  sources: z
    .array(z.string())
    .describe("Headings of the knowledge document sections you used"),
  handoff: escalationHandoffSchema
    .nullable()
    .describe("Required for escalate, null for reply"),
});

const nonEmptyText = z.string().trim().min(1);

export const agentDecisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reply"),
    message: nonEmptyText,
    sources: z.array(nonEmptyText),
  }),
  z.object({
    action: z.literal("escalate"),
    message: nonEmptyText,
    sources: z.array(nonEmptyText),
    handoff: escalationHandoffSchema.extend({
      customerWants: nonEmptyText,
      escalationReason: nonEmptyText,
    }),
  }),
]);

export type AgentDecision = z.infer<typeof agentDecisionSchema>;
