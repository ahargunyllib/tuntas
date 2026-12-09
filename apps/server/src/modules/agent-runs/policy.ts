import { aiHandoffSummarySchema, ticketUrgencySchema } from "@tuntas/contracts";
import type { HandoffSummary } from "@tuntas/db";
import { z } from "zod";

export const MAX_ATTEMPTS = 3;

export const AGENT_RUN_TIMEOUT_MS = 60_000;

export const AI_UNAVAILABLE_REASON = "AI unavailable";

export const DECISION_TOOL = "send-decision";

const escalationHandoffSchema = aiHandoffSummarySchema.extend({
  urgency: ticketUrgencySchema.describe(
    "high when the customer is losing money or access right now, or something is due today; low when nothing is time-sensitive; normal otherwise"
  ),
  urgencyReason: z
    .string()
    .describe("One short sentence on why you chose this urgency"),
});

export const modelDecisionSchema = z.object({
  action: z
    .enum(["reply", "escalate"])
    .describe(
      "reply when the knowledge or your tools answer every new customer message; escalate otherwise"
    ),
  message: z
    .string()
    .describe(
      "What the customer reads: the answer for reply, or a short note that a person will take over for escalate. Write in the customer's language."
    ),
  sources: z
    .array(
      z.object({
        ref: z
          .string()
          .describe(
            "The ref of a knowledge document or Q&A entry you used, such as D1 or Q2"
          ),
        section: z
          .string()
          .nullable()
          .describe(
            "The heading of the section you used in that document, or null for a Q&A entry"
          ),
      })
    )
    .describe("The knowledge you answered from; empty when none"),
  handoff: escalationHandoffSchema
    .nullable()
    .describe("Required for escalate, null for reply"),
});

const nonEmptyText = z.string().trim().min(1);

const citedSourceSchema = z.object({
  ref: nonEmptyText,
  section: z
    .string()
    .nullable()
    .transform((section) =>
      section === null || section.trim() === "" ? null : section.trim()
    ),
});

export const agentDecisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reply"),
    message: nonEmptyText,
    sources: z.array(citedSourceSchema),
  }),
  z.object({
    action: z.literal("escalate"),
    message: nonEmptyText,
    sources: z.array(citedSourceSchema),
    handoff: escalationHandoffSchema.extend({
      customerWants: nonEmptyText,
      escalationReason: nonEmptyText,
    }),
  }),
]);

export type AgentDecision = z.infer<typeof agentDecisionSchema>;

export const aiUnavailableHandoff = (
  customerMessages: string[],
  toolCalls: HandoffSummary["toolCalls"]
): HandoffSummary => ({
  customerWants: customerMessages.join("\n"),
  aiChecked: [],
  escalationReason: AI_UNAVAILABLE_REASON,
  suggestedNextSteps: [],
  urgencyReason: "",
  toolCalls,
});

export const nextAttemptDelayMs = (
  retryDelaysMs: readonly number[],
  attempts: number
) => retryDelaysMs[Math.min(attempts, retryDelaysMs.length) - 1] ?? 0;
