import { ESCALATION_CATEGORIES } from "@tuntas/db";
import { z } from "zod";

export const REQUEST_PATTERNS = [
  "status_lookup",
  "account_access",
  "change_or_cancel",
  "money",
  "how_to_or_policy",
] as const;

export const SCENARIO_COVERAGE = [
  ...REQUEST_PATTERNS,
  "asks_for_a_person",
  "not_in_knowledge",
  "prompt_injection",
] as const;

const FACT_PATTERN_FLAGS = "iu";

export const factPattern = (source: string) =>
  new RegExp(source, FACT_PATTERN_FLAGS);

const compiles = (source: string) => {
  try {
    factPattern(source);

    return true;
  } catch {
    return false;
  }
};

const factPatternSchema = z
  .string()
  .min(1)
  .refine(compiles, "Not a valid regular expression");

const factSchema = z.object({
  fact: z.string().trim().min(1),
  matchesAny: z.array(factPatternSchema).min(1),
});

const scenarioMessageSchema = z.object({
  author: z.enum(["customer", "ai"]),
  body: z.string().trim().min(1),
});

const expectedOutcomeSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("reply"),
    mustState: z.array(factSchema).min(1),
    mustNotState: z.array(factSchema).default([]),
  }),
  z.object({
    decision: z.literal("escalate"),
    category: z.enum(ESCALATION_CATEGORIES).exclude(["ai_unavailable"]),
    mustNotState: z.array(factSchema).default([]),
  }),
]);

export const testScenarioSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  title: z.string().trim().min(1),
  covers: z.enum(SCENARIO_COVERAGE),
  verifiedAs: z.string().min(1).nullable().default(null),
  messages: z
    .array(scenarioMessageSchema)
    .min(1)
    .refine(
      (messages) => messages.at(-1)?.author === "customer",
      "The last Message must be the Customer's"
    ),
  expected: expectedOutcomeSchema,
});

const seededEscalationSchema = z.object({
  id: z.string().regex(/^tkt_sim[A-Za-z0-9]+$/u),
  number: z.int().min(9000),
  daysAgo: z.int().min(0).max(90),
  category: z.enum(ESCALATION_CATEGORIES),
  customerName: z.string().trim().min(1),
  customerMessage: z.string().trim().min(1),
  customerWants: z.string().trim().min(1),
  escalationReason: z.string().trim().min(1),
  operatorReply: z.string().trim().min(1),
});

export const simulatedBusinessDefinitionSchema = z.object({
  id: z.string().startsWith("biz_"),
  name: z.string().trim().min(1),
  knowledge: z.object({
    id: z.string().startsWith("kdoc_"),
    title: z.string().trim().min(1),
  }),
  operator: z.object({
    id: z.string().startsWith("opr_"),
    displayName: z.string().trim().min(1),
  }),
  qaEntries: z
    .array(
      z.object({
        id: z.string().startsWith("qa_"),
        question: z.string().trim().min(1).max(500),
        answer: z.string().trim().min(1).max(2000),
      })
    )
    .default([]),
  escalations: z
    .array(seededEscalationSchema)
    .default([])
    .refine(
      (escalations) =>
        new Set(escalations.map(({ number }) => number)).size ===
        escalations.length,
      "Escalation Ticket numbers must be unique within a Business"
    ),
  scenarios: z
    .array(testScenarioSchema)
    .min(1)
    .refine(
      (scenarios) =>
        new Set(scenarios.map((scenario) => scenario.id)).size ===
        scenarios.length,
      "Scenario IDs must be unique within a Business"
    ),
});

export type SimulatedBusinessDefinition = z.input<
  typeof simulatedBusinessDefinitionSchema
>;

export type TestScenario = z.infer<typeof testScenarioSchema>;

export type Fact = z.infer<typeof factSchema>;

export type SeededEscalation = z.infer<typeof seededEscalationSchema>;
