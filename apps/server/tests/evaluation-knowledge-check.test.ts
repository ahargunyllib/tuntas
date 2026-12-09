import { SIMULATED_BUSINESSES } from "@tuntas/simulation";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vite-plus/test";

import {
  evaluateKnowledgeCheck,
  KNOWLEDGE_CHECK_BUSINESS,
} from "../src/modules/evaluation/knowledge-check.ts";
import type { ModelWarning } from "../src/modules/knowledge/check-policy.ts";
import { generated } from "./fake-model.ts";

const business = SIMULATED_BUSINESSES.find(
  ({ name }) => name === KNOWLEDGE_CHECK_BUSINESS
);

const modelFinding = (warnings: ModelWarning[]) =>
  new MockLanguageModelV4({
    modelId: "fake/checker",
    doGenerate: generated(JSON.stringify({ warnings })),
  });

const evaluateWith = async (warnings: ModelWarning[]) => {
  if (business === undefined) {
    throw new Error(`${KNOWLEDGE_CHECK_BUSINESS} is not a Simulated Business`);
  }

  const model = modelFinding(warnings);

  const result = await evaluateKnowledgeCheck(
    model,
    business,
    AbortSignal.timeout(10_000)
  );

  return { model, result };
};

describe("the evaluation's knowledge check", () => {
  it("passes when the model names both return policies in a conflict", async () => {
    const { model, result } = await evaluateWith([
      {
        kind: "conflict",
        refs: ["D1", "D2"],
        passage: "paling lambat 7 hari / paling lambat 14 hari",
        reason: "The return window differs.",
      },
    ]);

    expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).toContain(
      "paling lambat 14 hari"
    );
    expect(result).toMatchObject({
      businessName: KNOWLEDGE_CHECK_BUSINESS,
      passed: true,
      failures: [],
    });
  });

  it("fails when the conflict names only one of them", async () => {
    const { result } = await evaluateWith([
      {
        kind: "conflict",
        refs: ["D2"],
        passage: "paling lambat 14 hari",
        reason: "The return window differs.",
      },
    ]);

    expect(result).toMatchObject({
      passed: false,
      failures: [
        "Expected a conflict naming both return policies, got conflict",
      ],
    });
  });
});
