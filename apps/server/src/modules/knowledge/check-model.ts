import { generateText, Output } from "ai";
import type { LanguageModel } from "ai";
import { Result } from "better-result";
import { z } from "zod";

import { InvalidDecision } from "../agent-runs/errors.ts";
import type { DecideError } from "../agent-runs/errors.ts";
import {
  toModelError,
  truncated,
  usageOf,
  usageSoFar,
} from "../agent-runs/model.ts";
import type { ModelStep, ModelUsage } from "../agent-runs/model.ts";
import {
  knowledgeWarningsSchema,
  modelWarningsSchema,
} from "./check-policy.ts";
import type { ModelWarning } from "./check-policy.ts";
import { renderKnowledge } from "./policy.ts";
import type { Knowledge } from "./policy.ts";

const MAX_OUTPUT_TOKENS = 4096;

const MODEL_CALL_RETRIES = 2;

export interface KnowledgeCheckPrompt {
  instructions: string;
  knowledge: string;
}

export const buildKnowledgeCheckPrompt = (
  businessName: string,
  knowledge: Knowledge,
  today: Date
): KnowledgeCheckPrompt => ({
  instructions: [
    `You review the knowledge a customer-support AI answers from for ${businessName}. Today is ${today.toISOString().slice(0, 10)}.`,
    "Find problems that would make the AI give a customer a wrong or useless answer:",
    "- conflict: two places in the knowledge state different facts about the same thing, such as prices, time limits, opening hours, or policies. Name every ref involved.",
    "- outdated: text tied to a date or period that has already passed, such as a promotion that ended or a schedule for a past year.",
    "- unclear: text too vague to answer from, such as 'contact us for details' with no contact, or 'it depends' without saying on what.",
    "Report only problems you can quote. Do not report style, spelling, missing topics, or different wordings that mean the same thing. Report each problem once.",
    "In refs, name the ref of each document or qa_entry involved, such as D1 or Q2. In passage, quote the words that cause the problem. In reason, write one plain sentence the business admin can act on.",
    "If the knowledge has no problems, return an empty list.",
  ].join("\n"),
  knowledge: renderKnowledge(knowledge),
});

export interface KnowledgeCheckAnswer {
  warnings: ModelWarning[];
  usage: ModelUsage;
}

export const findKnowledgeWarnings = async (
  model: LanguageModel,
  prompt: KnowledgeCheckPrompt,
  signal: AbortSignal,
  timeoutMs: number
): Promise<Result<KnowledgeCheckAnswer, DecideError>> => {
  const timeout = AbortSignal.timeout(timeoutMs);
  const steps: ModelStep[] = [];

  const generated = await Result.tryPromise({
    try: async () =>
      await generateText({
        model,
        instructions: prompt.instructions,
        messages: [{ role: "user", content: prompt.knowledge }],
        output: Output.object({ schema: modelWarningsSchema }),
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        maxRetries: MODEL_CALL_RETRIES,
        abortSignal: AbortSignal.any([signal, timeout]),
        telemetry: {
          functionId: "knowledge_check",
          recordInputs: false,
          recordOutputs: false,
        },
        onStepEnd: (step) => {
          steps.push(step);
        },
      }),
    catch: (cause) =>
      toModelError(cause, timeout.aborted, timeoutMs, usageSoFar(steps)),
  });

  return generated.andThen((result) => {
    const usage = usageOf(result.finalStep.response.modelId, result.steps);
    const parsed = knowledgeWarningsSchema.safeParse(result.output);

    return parsed.success
      ? Result.ok({ warnings: parsed.data.warnings, usage })
      : Result.err(
          new InvalidDecision({
            message: truncated(z.prettifyError(parsed.error)),
            usage,
          })
        );
  });
};
