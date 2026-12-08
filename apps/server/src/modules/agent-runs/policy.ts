import { handoffSummarySchema, ticketUrgencySchema } from "@tuntas/contracts";
import type { HandoffSummary } from "@tuntas/db";
import { z } from "zod";

export const MAX_ATTEMPTS = 3;

export const DELAY_NOTICE =
  "Maaf, jawabannya butuh sedikit waktu lagi. Kami akan segera membalas di sini.";

export const AI_UNAVAILABLE_HANDOVER =
  "Pertanyaan Anda kami teruskan ke tim kami. Seseorang akan membalas di sini secepatnya.";

export const AI_UNAVAILABLE_REASON = "AI unavailable";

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

export const aiUnavailableHandoff = (
  customerMessages: string[]
): HandoffSummary => ({
  customerWants: customerMessages.join("\n"),
  aiChecked: [],
  escalationReason: AI_UNAVAILABLE_REASON,
  suggestedNextSteps: [],
});

export const nextAttemptDelayMs = (
  retryDelaysMs: readonly number[],
  attempts: number
) => retryDelaysMs[Math.min(attempts, retryDelaysMs.length) - 1] ?? 0;
