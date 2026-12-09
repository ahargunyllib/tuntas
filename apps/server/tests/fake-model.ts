import { MockLanguageModelV4 } from "ai/test";
import type { z } from "zod";

import { DECISION_TOOL } from "../src/modules/agent-runs/policy.ts";
import type { modelDecisionSchema } from "../src/modules/agent-runs/policy.ts";

export type FakeModel = MockLanguageModelV4;

type GenerateResult = Awaited<ReturnType<FakeModel["doGenerate"]>>;

type ModelDecision = z.input<typeof modelDecisionSchema>;

export const FAKE_USAGE = {
  inputTokens: 812,
  outputTokens: 64,
  reasoningTokens: 24,
  cacheReadTokens: 512,
  cacheWriteTokens: 100,
};

export const FAKE_COST_USD = 0.000042;

export const generated = (text: string): GenerateResult => ({
  content: [{ type: "text", text }],
  finishReason: { unified: "stop", raw: "stop" },
  usage: {
    inputTokens: {
      total: FAKE_USAGE.inputTokens,
      noCache:
        FAKE_USAGE.inputTokens -
        FAKE_USAGE.cacheReadTokens -
        FAKE_USAGE.cacheWriteTokens,
      cacheRead: FAKE_USAGE.cacheReadTokens,
      cacheWrite: FAKE_USAGE.cacheWriteTokens,
    },
    outputTokens: {
      total: FAKE_USAGE.outputTokens,
      text: FAKE_USAGE.outputTokens - FAKE_USAGE.reasoningTokens,
      reasoning: FAKE_USAGE.reasoningTokens,
    },
  },
  warnings: [],
});

export const billed = (result: GenerateResult): GenerateResult => ({
  ...result,
  providerMetadata: { openrouter: { usage: { cost: FAKE_COST_USD } } },
});

export const modelAnsweringInvalidly = () =>
  new MockLanguageModelV4({
    modelId: "fake/decider",
    doGenerate: billed(generated("Pesanan dikirim besok.")),
  });

type ToolInput = Record<string, string | number | boolean>;

export interface ScriptedToolCall {
  toolName: string;
  input: ToolInput | ModelDecision;
}

export const toolCallsStep = (calls: ScriptedToolCall[]): GenerateResult => ({
  ...generated(""),
  content: calls.map(({ toolName, input }, index) => ({
    type: "tool-call",
    toolCallId: `call_${index}_${toolName}`,
    toolName,
    input: JSON.stringify(input),
  })),
  finishReason: { unified: "tool-calls", raw: "tool_calls" },
});

const toolCallStep = (toolName: string, input: ToolInput) =>
  toolCallsStep([{ toolName, input }]);

export const businessToolsOffered = (model: FakeModel) =>
  (model.doGenerateCalls[0]?.tools ?? [])
    .map(({ name }) => name)
    .filter((name) => name !== DECISION_TOOL);

export const decisionCall = (decision: ModelDecision): ScriptedToolCall => ({
  toolName: DECISION_TOOL,
  input: decision,
});

export const decisionStep = (decision: ModelDecision) =>
  toolCallsStep([decisionCall(decision)]);

export const modelAnswering = (decision: ModelDecision) =>
  new MockLanguageModelV4({
    modelId: "fake/decider",
    doGenerate: billed(decisionStep(decision)),
  });

export const modelAnsweringAfter = (
  decision: ModelDecision,
  meanwhile: () => Promise<void>
) =>
  new MockLanguageModelV4({
    modelId: "fake/decider",
    doGenerate: async () => {
      await meanwhile();

      return decisionStep(decision);
    },
  });

export const modelStepping = (stepResults: GenerateResult[]) =>
  new MockLanguageModelV4({
    modelId: "fake/stepper",
    doGenerate: stepResults.map(billed),
  });

export const failingModelAfter = (meanwhile: () => Promise<void>) =>
  new MockLanguageModelV4({
    modelId: "fake/broken",
    doGenerate: async () => {
      await meanwhile();

      throw new Error("provider is down");
    },
  });

export const failingModel = () =>
  new MockLanguageModelV4({
    modelId: "fake/broken",
    doGenerate: () => {
      throw new Error("provider is down");
    },
  });

export const hangingModel = () =>
  new MockLanguageModelV4({
    modelId: "fake/slow",
    doGenerate: async ({ abortSignal }) => {
      const { promise, reject } = Promise.withResolvers<never>();
      abortSignal?.addEventListener("abort", () => {
        reject(abortSignal.reason);
      });

      return await promise;
    },
  });

export const REPLY = {
  action: "reply",
  message: "Pesanan dikirim dalam 2 hari kerja.",
  sources: [{ ref: "D1", section: "Pengiriman" }],
  handoff: null,
} satisfies ModelDecision;

export const ESCALATION = {
  action: "escalate",
  message: "Tim kami akan membantu Anda di sini.",
  sources: [{ ref: "D1", section: "Pengembalian" }],
  handoff: {
    customerWants: "Refund for a damaged blender",
    aiChecked: [
      { finding: "Returns are accepted within 7 days", source: "Pengembalian" },
    ],
    escalationReason: "Refunds need an operator",
    category: "needs_action",
    suggestedNextSteps: ["Ask for a photo of the damage"],
    urgency: "high",
    urgencyReason: "The customer paid for a blender they can't use",
  },
} satisfies ModelDecision;

export const modelCallingToolThenHanging = (
  toolName: string,
  input: Record<string, string | number | boolean>
) => {
  let calls = 0;

  return new MockLanguageModelV4({
    modelId: "fake/tool-user",
    doGenerate: async ({ abortSignal }) => {
      calls += 1;

      if (calls === 1) {
        return await Promise.resolve(billed(toolCallStep(toolName, input)));
      }

      const { promise, reject } = Promise.withResolvers<never>();
      abortSignal?.addEventListener("abort", () => {
        reject(abortSignal.reason);
      });

      return await promise;
    },
  });
};

export const modelCallingToolThen = (
  toolName: string,
  input: Record<string, string | number | boolean>,
  decision: ModelDecision
) => {
  let calls = 0;

  return new MockLanguageModelV4({
    modelId: "fake/tool-user",
    doGenerate: async () => {
      calls += 1;

      return await Promise.resolve(
        billed(
          calls === 1 ? toolCallStep(toolName, input) : decisionStep(decision)
        )
      );
    },
  });
};
