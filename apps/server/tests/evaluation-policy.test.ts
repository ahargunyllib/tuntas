import { parseId } from "@tuntas/db";
import type { TestScenario } from "@tuntas/simulation/schema";
import { describe, expect, it } from "vite-plus/test";

import type { AgentDecision } from "../src/modules/agent-runs/policy.ts";
import {
  checkDecision,
  compareReports,
  scenarioResult,
  summarize,
} from "../src/modules/evaluation/policy.ts";
import type { ScenarioRun } from "../src/modules/evaluation/report.ts";

const REPLY_EXPECTED: TestScenario["expected"] = {
  decision: "reply",
  mustState: [
    {
      fact: "Free shipping from Rp300,000",
      matchesAny: [String.raw`300(\.000|\s?ribu)`],
    },
    {
      fact: "3 to 5 working days",
      matchesAny: [String.raw`3\s*(-|sampai)\s*5`],
    },
  ],
  mustNotState: [
    { fact: "Cash on delivery", matchesAny: [String.raw`\bcod\b`] },
  ],
};

const SCENARIO: TestScenario = {
  id: "shipping",
  title: "Shipping",
  covers: "how_to_or_policy",
  verifiedAs: null,
  messages: [{ author: "customer", body: "Berapa lama kirim ke Surabaya?" }],
  expected: REPLY_EXPECTED,
};

const reply = (message: string): AgentDecision => ({
  action: "reply",
  message,
  sources: [{ ref: "D1", section: "Pengiriman" }],
});

const escalation = (
  category: "missing_knowledge" | "needs_action"
): AgentDecision => ({
  action: "escalate",
  message: "Tim kami akan membantu.",
  sources: [],
  handoff: {
    customerWants: "A bulk discount",
    aiChecked: [],
    escalationReason: "The knowledge has no bulk prices",
    category,
    suggestedNextSteps: [],
    urgencyReason: "",
    urgency: "normal",
  },
});

const run = (passed: boolean): ScenarioRun => ({
  passed,
  decision: "reply",
  category: null,
  message: "",
  failures: passed ? [] : ["Missing: something"],
  costUsd: 0.0001,
  inputTokens: 900,
  outputTokens: 60,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  durationMs: 1200,
});

const reportWith = (runs: ScenarioRun[]) =>
  summarize(
    {
      startedAt: new Date("2026-12-09T00:00:00Z"),
      model: "fake/decider",
      repeat: runs.length,
    },
    [
      scenarioResult(
        {
          businessId: parseId("business", "biz_simRumahRapi"),
          businessName: "Rumah Rapi",
          scenario: SCENARIO,
        },
        runs
      ),
    ]
  );

describe("evaluation policy", () => {
  it("passes a reply that states every required fact, in any letter case", () => {
    expect(
      checkDecision(
        REPLY_EXPECTED,
        reply("Gratis ongkir mulai 300 RIBU, sampai dalam 3-5 hari kerja.")
      )
    ).toStrictEqual([]);
  });

  it("names each fact a reply misses and each fact it must not state", () => {
    expect(
      checkDecision(REPLY_EXPECTED, reply("Sampai 3 sampai 5 hari, bisa COD."))
    ).toStrictEqual([
      "Missing: Free shipping from Rp300,000",
      "Stated: Cash on delivery",
    ]);
  });

  it("fails a run on the decision alone when the AI escalates instead of replying", () => {
    expect(
      checkDecision(REPLY_EXPECTED, {
        action: "escalate",
        message: "Tim kami akan membantu.",
        sources: [],
        handoff: {
          customerWants: "Shipping time",
          aiChecked: [],
          escalationReason: "Unsure",
          category: "missing_knowledge",
          suggestedNextSteps: [],
          urgencyReason: "",
          urgency: "normal",
        },
      })
    ).toStrictEqual(["Expected reply, got escalate"]);
  });

  it("fails an escalation in another category than the scenario expects", () => {
    const expected: TestScenario["expected"] = {
      decision: "escalate",
      category: "missing_knowledge",
      mustNotState: [],
    };

    expect([
      checkDecision(expected, escalation("missing_knowledge")),
      checkDecision(expected, escalation("needs_action")),
    ]).toStrictEqual([
      [],
      ["Expected category missing_knowledge, got needs_action"],
    ]);
  });

  it("passes a scenario only when every one of its runs passes", () => {
    const report = reportWith([run(true), run(false), run(true)]);

    expect(report.scenarios[0]).toMatchObject({ passed: false, passedRuns: 2 });
    expect(report.businesses[0]).toMatchObject({ scenarios: 1, passed: 0 });
    expect(report.total.costUsd).toBeCloseTo(0.0003);
  });

  it("lists a scenario that passed before and fails now as a change", () => {
    const before = reportWith([run(true), run(true)]);
    const after = reportWith([run(true), run(false)]);

    expect(compareReports(before, before)).toStrictEqual([]);
    expect(compareReports(before, after)).toMatchObject([
      {
        scenarioId: "shipping",
        before: { passed: true },
        after: { passed: false },
      },
    ]);
  });
});
