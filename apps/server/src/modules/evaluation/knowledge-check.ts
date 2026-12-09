import { createId } from "@tuntas/db";
import type { SimulatedBusiness } from "@tuntas/simulation";
import type { LanguageModel } from "ai";

import {
  findKnowledgeWarnings,
  buildKnowledgeCheckPrompt,
} from "../knowledge/check-model.ts";
import {
  resolveWarnings,
  sourceIdOf,
  KNOWLEDGE_CHECK_TIMEOUT_MS,
} from "../knowledge/check-policy.ts";
import type { FoundWarning } from "../knowledge/check-policy.ts";
import { labelKnowledge } from "../knowledge/policy.ts";
import type { KnowledgeCheckResult } from "./report.ts";

export const KNOWLEDGE_CHECK_BUSINESS = "Rumah Rapi";

const CONFLICTING_DOCUMENT = {
  title: "FAQ retur",
  body: "## Retur\n\nRetur bisa diajukan paling lambat 14 hari setelah barang diterima.",
};

export const checkConflictFound = (
  found: FoundWarning[],
  documentIds: [string, string]
) =>
  found.some(
    ({ kind, sources }) =>
      kind === "conflict" &&
      documentIds.every((id) =>
        sources.some((source) => sourceIdOf(source) === id)
      )
  )
    ? []
    : [
        `Expected a conflict naming both return policies, got ${found.length === 0 ? "no warnings" : found.map(({ kind }) => kind).join(", ")}`,
      ];

export const evaluateKnowledgeCheck = async (
  model: LanguageModel,
  business: SimulatedBusiness,
  signal: AbortSignal
): Promise<KnowledgeCheckResult> => {
  const conflicting = {
    id: createId("knowledgeDocument"),
    ...CONFLICTING_DOCUMENT,
  };

  const knowledge = labelKnowledge(
    [business.knowledge, conflicting],
    business.qaEntries
  );

  const startedAt = performance.now();

  const answer = await findKnowledgeWarnings(
    model,
    buildKnowledgeCheckPrompt(business.name, knowledge, new Date()),
    signal,
    KNOWLEDGE_CHECK_TIMEOUT_MS
  );

  const durationMs = Math.round(performance.now() - startedAt);

  if (answer.isErr()) {
    return {
      businessName: business.name,
      passed: false,
      failures: [`${answer.error._tag}: ${answer.error.message}`],
      costUsd: answer.error.usage?.costUsd ?? null,
      durationMs,
    };
  }

  const failures = checkConflictFound(
    resolveWarnings(knowledge, answer.value.warnings),
    [business.knowledge.id, conflicting.id]
  );

  return {
    businessName: business.name,
    passed: failures.length === 0,
    failures,
    costUsd: answer.value.usage.costUsd,
    durationMs,
  };
};
