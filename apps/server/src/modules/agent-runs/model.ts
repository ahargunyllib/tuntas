import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, isStepCount, NoObjectGeneratedError, Output } from "ai";
import type { LanguageModel, LanguageModelUsage, ToolSet } from "ai";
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
  reasoningTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  costUsd: number | null;
}

export interface ModelStep {
  response: { modelId: string };
  usage: LanguageModelUsage;
  providerMetadata: unknown;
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

const sumOf = (values: readonly (number | undefined)[]) =>
  values.every((value) => value === undefined)
    ? null
    : values.reduce<number>((sum, value) => sum + (value ?? 0), 0);

export const truncated = (text: string) => text.slice(0, ERROR_TEXT_LIMIT);

export const noUsage = (model: string): ModelUsage => ({
  model,
  inputTokens: null,
  outputTokens: null,
  reasoningTokens: null,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  costUsd: null,
});

export const usageOf = (
  model: string,
  steps: readonly ModelStep[]
): ModelUsage => ({
  model,
  inputTokens: sumOf(steps.map(({ usage }) => usage.inputTokens)),
  outputTokens: sumOf(steps.map(({ usage }) => usage.outputTokens)),
  reasoningTokens: sumOf(
    steps.map(({ usage }) => usage.outputTokenDetails.reasoningTokens)
  ),
  cacheReadTokens: sumOf(
    steps.map(({ usage }) => usage.inputTokenDetails.cacheReadTokens)
  ),
  cacheWriteTokens: sumOf(
    steps.map(({ usage }) => usage.inputTokenDetails.cacheWriteTokens)
  ),
  costUsd: sumOf(
    steps.map(
      ({ providerMetadata }) =>
        openRouterMetadataSchema.safeParse(providerMetadata).data?.openrouter
          .usage.cost
    )
  ),
});

export const usageSoFar = (steps: readonly ModelStep[]) => {
  const last = steps.at(-1);

  return last === undefined ? null : usageOf(last.response.modelId, steps);
};

export const toModelError = (
  cause: unknown,
  timedOut: boolean,
  timeoutMs: number,
  usage: ModelUsage | null
) => {
  if (timedOut) {
    return new RunTimedOut({
      message: `Aborted after ${timeoutMs} ms without a decision`,
      usage,
    });
  }

  const message = truncated(
    z.instanceof(Error).safeParse(cause).data?.message ?? "Model call failed"
  );

  return NoObjectGeneratedError.isInstance(cause)
    ? new InvalidDecision({ message, usage })
    : new ModelCallFailed({ cause, message, usage });
};

export const decide = async (
  model: LanguageModel,
  prompt: AgentPrompt,
  tools: ToolSet,
  signal: AbortSignal,
  timeoutMs: number
): Promise<Result<ModelAnswer, DecideError>> => {
  const timeout = AbortSignal.timeout(timeoutMs);
  const steps: ModelStep[] = [];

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
        onStepEnd: (step) => {
          steps.push(step);
        },
      }),
    catch: (cause) =>
      toModelError(cause, timeout.aborted, timeoutMs, usageSoFar(steps)),
  });

  return generated.andThen((result) => {
    const usage = usageOf(result.finalStep.response.modelId, result.steps);

    const decision = agentDecisionSchema.safeParse(result.output);

    return decision.success
      ? Result.ok({ decision: decision.data, usage })
      : Result.err(
          new InvalidDecision({
            message: truncated(z.prettifyError(decision.error)),
            usage,
          })
        );
  });
};
