import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, isStepCount, NoObjectGeneratedError, tool } from "ai";
import type {
  LanguageModel,
  LanguageModelUsage,
  StopCondition,
  ToolSet,
} from "ai";
import { Result } from "better-result";
import { z } from "zod";

import { MAX_TOOL_STEPS } from "../tools/policy.ts";
import { InvalidDecision, ModelCallFailed, RunTimedOut } from "./errors.ts";
import type { DecideError } from "./errors.ts";
import {
  agentDecisionSchema,
  DECISION_TOOL,
  modelDecisionSchema,
} from "./policy.ts";
import type { AgentDecision } from "./policy.ts";
import type { AgentPrompt } from "./prompt.ts";

export type AgentModel = Exclude<LanguageModel, string>;

export const DEFAULT_AI_MODEL = "anthropic/claude-haiku-5.5";

const REASONING_EFFORT = "medium";

const MAX_OUTPUT_TOKENS = 2048;

const MODEL_CALL_RETRIES = 2;

const ERROR_TEXT_LIMIT = 500;

const CACHED_THROUGH_HERE = {
  openrouter: { cacheControl: { type: "ephemeral" } },
};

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

const NOT_SENT_WITH_OTHER_TOOLS =
  "Not sent. Wait for the results of the other tools, then call this tool on its own.";

const decisionTool = tool({
  description:
    "Send your decision to the customer. Call it once, on its own, as your last step. The customer reads only its message and nothing after it, so call the tools you need first, and never send a message that only says you will check.",
  inputSchema: modelDecisionSchema.superRefine((decision, context) => {
    for (const { message, path } of agentDecisionSchema.safeParse(decision)
      .error?.issues ?? []) {
      context.addIssue({ code: "custom", message, path });
    }
  }),
  execute: () => NOT_SENT_WITH_OTHER_TOOLS,
});

interface StepWithToolCalls {
  toolCalls: readonly {
    toolName: string;
    input: unknown;
    invalid?: boolean | undefined;
  }[];
}

const decisionOf = (step: StepWithToolCalls | undefined) => {
  const [only, ...others] = step?.toolCalls ?? [];

  return only?.toolName === DECISION_TOOL &&
    only.invalid !== true &&
    others.length === 0
    ? agentDecisionSchema.safeParse(only.input).data
    : undefined;
};

const decisionSent: StopCondition<ToolSet> = ({ steps }) =>
  decisionOf(steps.at(-1)) !== undefined;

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
        instructions: {
          role: "system",
          content: prompt.instructions,
          providerOptions: CACHED_THROUGH_HERE,
        },
        messages: prompt.messages,
        tools: { ...tools, [DECISION_TOOL]: decisionTool },
        stopWhen: [decisionSent, isStepCount(MAX_TOOL_STEPS + 1)],
        prepareStep: ({ stepNumber }) =>
          stepNumber >= MAX_TOOL_STEPS ? { activeTools: [DECISION_TOOL] } : {},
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

    const decision = decisionOf(result.finalStep);

    return decision === undefined
      ? Result.err(
          new InvalidDecision({
            message: `Ended without a valid ${DECISION_TOOL} call`,
            usage,
          })
        )
      : Result.ok({ decision, usage });
  });
};
