import { AGENT_DECISIONS, ESCALATION_CATEGORIES } from "@tuntas/db";
import { SCENARIO_COVERAGE } from "@tuntas/simulation/schema";
import { z } from "zod";

const scenarioRunSchema = z.object({
  passed: z.boolean(),
  decision: z.enum(AGENT_DECISIONS).nullable(),
  category: z.enum(ESCALATION_CATEGORIES).nullable().default(null),
  message: z.string().nullable(),
  failures: z.array(z.string()),
  costUsd: z.number().nullable(),
  inputTokens: z.number().nullable(),
  outputTokens: z.number().nullable(),
  cacheReadTokens: z.number().nullable().default(null),
  cacheWriteTokens: z.number().nullable().default(null),
  durationMs: z.number(),
});

const scenarioResultSchema = z.object({
  businessId: z.string(),
  businessName: z.string(),
  scenarioId: z.string(),
  title: z.string(),
  covers: z.enum(SCENARIO_COVERAGE),
  expectedDecision: z.enum(AGENT_DECISIONS),
  passed: z.boolean(),
  passedRuns: z.number().int(),
  runs: z.array(scenarioRunSchema),
});

const tallySchema = z.object({
  scenarios: z.number().int(),
  passed: z.number().int(),
  costUsd: z.number(),
  medianDurationMs: z.number().nullable(),
  p95DurationMs: z.number().nullable(),
});

const knowledgeCheckResultSchema = z.object({
  businessName: z.string(),
  passed: z.boolean(),
  failures: z.array(z.string()),
  costUsd: z.number().nullable(),
  durationMs: z.number(),
});

export const evaluationReportSchema = z.object({
  startedAt: z.iso.datetime(),
  model: z.string(),
  repeat: z.number().int().positive(),
  total: tallySchema,
  businesses: z.array(
    tallySchema.extend({ businessId: z.string(), businessName: z.string() })
  ),
  scenarios: z.array(scenarioResultSchema),
  knowledgeCheck: knowledgeCheckResultSchema.optional(),
});

export type ScenarioRun = z.infer<typeof scenarioRunSchema>;

export type ScenarioResult = z.infer<typeof scenarioResultSchema>;

export type KnowledgeCheckResult = z.infer<typeof knowledgeCheckResultSchema>;

export type EvaluationReport = z.infer<typeof evaluationReportSchema>;
