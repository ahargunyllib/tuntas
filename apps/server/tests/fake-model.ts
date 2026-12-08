import { MockLanguageModelV4 } from "ai/test";
import type { z } from "zod";

import type { modelDecisionSchema } from "../src/modules/agent-runs/policy.ts";

export type FakeModel = MockLanguageModelV4;

type GenerateResult = Awaited<ReturnType<FakeModel["doGenerate"]>>;

type ModelDecision = z.input<typeof modelDecisionSchema>;

export const FAKE_USAGE = { inputTokens: 812, outputTokens: 64 };

export const generated = (text: string): GenerateResult => ({
  content: [{ type: "text", text }],
  finishReason: { unified: "stop", raw: "stop" },
  usage: {
    inputTokens: {
      total: FAKE_USAGE.inputTokens,
      noCache: FAKE_USAGE.inputTokens,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: {
      total: FAKE_USAGE.outputTokens,
      text: FAKE_USAGE.outputTokens,
      reasoning: undefined,
    },
  },
  warnings: [],
});

export const modelAnswering = (decision: ModelDecision) =>
  new MockLanguageModelV4({
    modelId: "fake/decider",
    doGenerate: generated(JSON.stringify(decision)),
  });

export const modelAnsweringAfter = (
  decision: ModelDecision,
  meanwhile: () => Promise<void>
) =>
  new MockLanguageModelV4({
    modelId: "fake/decider",
    doGenerate: async () => {
      await meanwhile();

      return generated(JSON.stringify(decision));
    },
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
  sources: ["Pengiriman"],
  handoff: null,
} satisfies ModelDecision;

export const ESCALATION = {
  action: "escalate",
  message: "Tim kami akan membantu Anda di sini.",
  sources: ["Pengembalian"],
  handoff: {
    customerWants: "Refund for a damaged blender",
    aiChecked: [
      { finding: "Returns are accepted within 7 days", source: "Pengembalian" },
    ],
    escalationReason: "Refunds need an operator",
    suggestedNextSteps: ["Ask for a photo of the damage"],
    urgency: "high",
  },
} satisfies ModelDecision;
