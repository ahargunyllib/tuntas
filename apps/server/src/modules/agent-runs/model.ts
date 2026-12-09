import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, isStepCount, NoObjectGeneratedError, Output } from "ai";
import type { LanguageModel, ToolSet } from "ai";
import { Result } from "better-result";
import { z } from "zod";

import { MAX_TOOL_STEPS } from "../tools/policy.ts";
import { InvalidDecision, ModelCallFailed, RunTimedOut } from "./errors.ts";
import type { DecideError } from "./errors.ts";
import { agentDecisionSchema, modelDecisionSchema } from "./policy.ts";
import type { AgentDecision } from "./policy.ts";
import type { AgentPrompt } from "./prompt.ts";

export type AgentModel = Exclude<LanguageModel, string>;

export const DEFAULT_AI_MODEL = "anthropic/claude-haiku-5.5";

const REASONING_EFFORT = "medium";

const MAX_OUTPUT_TOKENS = 2048;

const MODEL_CALL_RETRIES = 2;

const ERROR_TEXT_LIMIT = 500;

export interface ModelUsage {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
}

export interface ModelAnswer {
  decision: AgentDecision;
  usage: ModelUsage;
}

const openRouterMetadataSchema = z.object({
  openrouter: z.object({ usage: z.object({ cost: z.number() }) }),
});

export const createOpenRouterModel = (
  apiKey: string,
  modelId: string
): AgentModel =>
  createOpenRouter({ apiKey }).chat(modelId, {
    usage: { include: true },
    provider: { require_parameters: true },
    reasoning: { effort: REASONING_EFFORT },
  });

const totalCost = (steps: readonly { providerMetadata: unknown }[]) => {
  const costs = steps.map(
    ({ providerMetadata }) =>
      openRouterMetadataSchema.safeParse(providerMetadata).data?.openrouter
        .usage.cost
  );

  return costs.every((cost) => cost === undefined)
    ? null
    : costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0);
};

export const truncated = (text: string) => text.slice(0, ERROR_TEXT_LIMIT);

export const usageOf = (result: {
  finalStep: { response: { modelId: string } };
  usage: { inputTokens: number | undefined; outputTokens: number | undefined };
  steps: readonly { providerMetadata: unknown }[];
}): ModelUsage => ({
  model: result.finalStep.response.modelId,
  inputTokens: result.usage.inputTokens ?? null,
  outputTokens: result.usage.outputTokens ?? null,
  costUsd: totalCost(result.steps),
});

export const toModelError = (
  cause: unknown,
  timedOut: boolean,
  timeoutMs: number
) => {
  if (timedOut) {
    return new RunTimedOut({ message: `No decision within ${timeoutMs} ms` });
  }

  const message = truncated(
    z.instanceof(Error).safeParse(cause).data?.message ?? "Model call failed"
  );

  return NoObjectGeneratedError.isInstance(cause)
    ? new InvalidDecision({ message })
    : new ModelCallFailed({ cause, message });
};

export const decide = async (
  model: LanguageModel,
  prompt: AgentPrompt,
  tools: ToolSet,
  signal: AbortSignal,
  timeoutMs: number
): Promise<Result<ModelAnswer, DecideError>> => {
  const timeout = AbortSignal.timeout(timeoutMs);

  const generated = await Result.tryPromise({
    try: async () =>
      await generateText({
        model,
        instructions: prompt.instructions,
        messages: prompt.messages,
        output: Output.object({ schema: modelDecisionSchema }),
        tools,
        stopWhen: isStepCount(MAX_TOOL_STEPS + 1),
        prepareStep: ({ stepNumber }) =>
          stepNumber >= MAX_TOOL_STEPS ? { toolChoice: "none" } : {},
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        maxRetries: MODEL_CALL_RETRIES,
        abortSignal: AbortSignal.any([signal, timeout]),
        telemetry: {
          functionId: "agent_run",
          recordInputs: false,
          recordOutputs: false,
        },
      }),
    catch: (cause) => toModelError(cause, timeout.aborted, timeoutMs),
  });

  return generated.andThen((result) => {
    const usage = usageOf(result);

    const decision = agentDecisionSchema.safeParse(result.output);

    return decision.success
      ? Result.ok({ decision: decision.data, usage })
      : Result.err(
          new InvalidDecision({
            message: truncated(z.prettifyError(decision.error)),
          })
        );
  });
};
