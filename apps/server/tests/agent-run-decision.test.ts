import { createId } from "@tuntas/db";
import { tool } from "ai";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { decide } from "../src/modules/agent-runs/model.ts";
import { DECISION_TOOL } from "../src/modules/agent-runs/policy.ts";
import { buildPrompt } from "../src/modules/agent-runs/prompt.ts";
import { labelKnowledge } from "../src/modules/knowledge/policy.ts";
import { MAX_TOOL_STEPS } from "../src/modules/tools/policy.ts";
import {
  decisionCall,
  decisionStep,
  ESCALATION,
  failingModel,
  FAKE_COST_USD,
  FAKE_USAGE,
  generated,
  hangingModel,
  modelAnswering,
  modelAnsweringInvalidly,
  modelCallingToolThen,
  modelCallingToolThenHanging,
  modelStepping,
  REPLY,
  toolCallsStep,
} from "./fake-model.ts";
import type { FakeModel } from "./fake-model.ts";

const TIMEOUT_MS = 5000;

const prompt = buildPrompt({
  businessName: "Toko Contoh",
  hasTools: false,
  awaitingVerification: [],
  proposable: [],
  knowledge: labelKnowledge(
    [
      {
        id: createId("knowledgeDocument"),
        title: "Kebijakan toko",
        body: "## Pengiriman\nPesanan dikirim dalam 2 hari kerja.",
      },
      {
        id: createId("knowledgeDocument"),
        title: "Jam buka",
        body: "## Jam buka\nSenin sampai Jumat, 09.00 sampai 17.00.",
      },
    ],
    [
      {
        id: createId("qaEntry"),
        question: "Bisa bayar pakai QRIS?",
        answer: "Bisa.",
      },
    ]
  ),
  messages: [
    { author: "customer", body: "Halo" },
    { author: "ai", body: "Halo, ada yang bisa dibantu?" },
    { author: "customer", body: "Kapan pesanan saya dikirim?" },
  ],
});

const decideWith = async (model: FakeModel, timeoutMs = TIMEOUT_MS) =>
  await decide(model, prompt, {}, new AbortController().signal, timeoutMs);

const decideWithLookup = async (model: FakeModel, timeoutMs = TIMEOUT_MS) =>
  await decide(
    model,
    prompt,
    {
      lookup: tool({
        inputSchema: z.object({}),
        execute: () => "found",
      }),
    },
    new AbortController().signal,
    timeoutMs
  );

describe(buildPrompt, () => {
  it("puts every Knowledge document and Q&A entry in the instructions under its ref and keeps the Messages in order", () => {
    expect(prompt.instructions).toContain(
      '<qa_entry ref="Q1">\nQuestion: Bisa bayar pakai QRIS?\nAnswer: Bisa.\n</qa_entry>'
    );
    expect(prompt.instructions).toContain(
      '<document ref="D1" title="Kebijakan toko">\n## Pengiriman\nPesanan dikirim dalam 2 hari kerja.\n</document>'
    );
    expect(prompt.instructions).toContain(
      '<document ref="D2" title="Jam buka">\n## Jam buka\nSenin sampai Jumat, 09.00 sampai 17.00.\n</document>'
    );
    expect(prompt.messages).toStrictEqual([
      { role: "user", content: "Halo" },
      { role: "assistant", content: "Halo, ada yang bisa dibantu?" },
      { role: "user", content: "Kapan pesanan saya dikirim?" },
    ]);
  });

  it("names the tools that only propose an action and asks to escalate after one", () => {
    const { instructions } = buildPrompt({
      businessName: "Toko Contoh",
      hasTools: true,
      awaitingVerification: [],
      proposable: ["refund_order", "cancel_order"],
      knowledge: labelKnowledge([]),
      messages: [],
    });

    expect(instructions).toContain(
      "- These tools don't act right away: refund_order, cancel_order. Calling one proposes the action to a person from the team, who approves or rejects it. Propose at most one action, then escalate. Never tell the customer the action is done."
    );
  });
});

describe(decide, () => {
  it("reads a reply with the model, tokens, and OpenRouter cost", async () => {
    const answer = await decideWith(modelAnswering(REPLY));

    expect(answer.unwrap()).toStrictEqual({
      decision: {
        action: "reply",
        message: REPLY.message,
        sources: REPLY.sources,
      },
      usage: { model: "fake/decider", ...FAKE_USAGE, costUsd: FAKE_COST_USD },
    });
  });

  it("adds up the tokens and cost of every step that called a tool", async () => {
    const answer = await decideWithLookup(
      modelCallingToolThen("lookup", {}, REPLY)
    );

    expect(answer.unwrap().usage).toStrictEqual({
      model: "fake/tool-user",
      inputTokens: FAKE_USAGE.inputTokens * 2,
      outputTokens: FAKE_USAGE.outputTokens * 2,
      reasoningTokens: FAKE_USAGE.reasoningTokens * 2,
      cacheReadTokens: FAKE_USAGE.cacheReadTokens * 2,
      cacheWriteTokens: FAKE_USAGE.cacheWriteTokens * 2,
      costUsd: FAKE_COST_USD * 2,
    });
  });

  it("reads an escalation with its Handoff summary and urgency", async () => {
    const answer = await decideWith(modelAnswering(ESCALATION));

    expect(answer.unwrap().decision).toStrictEqual(ESCALATION);
  });

  it("refuses an escalation without a Handoff summary on every step, and keeps what the steps cost", async () => {
    const answer = await decideWith(
      modelAnswering({ ...ESCALATION, handoff: null })
    );

    expect(answer.isErr() && answer.error).toMatchObject({
      _tag: "InvalidDecision",
      usage: { model: "fake/decider", costUsd: FAKE_COST_USD * 6 },
    });
  });

  it("lets the model correct an invalid decision in the same run", async () => {
    const model = modelStepping([
      decisionStep({ ...REPLY, message: "" }),
      decisionStep(REPLY),
    ]);

    const answer = await decideWith(model);

    expect(answer.unwrap()).toMatchObject({
      decision: { action: "reply", message: REPLY.message },
      usage: { costUsd: FAKE_COST_USD * 2 },
    });
  });

  it("doesn't take a decision written as text instead of sent with the decision tool", async () => {
    const answer = await decideWith(
      modelStepping([generated(JSON.stringify(REPLY))])
    );

    expect(answer.isErr() && answer.error).toMatchObject({
      _tag: "InvalidDecision",
      usage: { model: "fake/stepper", ...FAKE_USAGE, costUsd: FAKE_COST_USD },
    });
  });

  it("doesn't take a decision sent together with another tool, and waits for the one sent after the tool's result", async () => {
    const model = modelStepping([
      toolCallsStep([
        { toolName: "lookup", input: {} },
        decisionCall({ ...REPLY, message: "Baik, saya cek dulu." }),
      ]),
      decisionStep(REPLY),
    ]);

    const answer = await decideWithLookup(model);

    expect(answer.unwrap().decision.message).toBe(REPLY.message);
    expect(model.doGenerateCalls).toHaveLength(2);
  });

  it("offers only the decision tool once the tool steps run out", async () => {
    const model = modelStepping([
      ...Array.from({ length: MAX_TOOL_STEPS }, () =>
        toolCallsStep([{ toolName: "lookup", input: {} }])
      ),
      decisionStep(REPLY),
    ]);

    const answer = await decideWithLookup(model);

    const offered = model.doGenerateCalls.map(({ tools }) =>
      tools?.map(({ name }) => name)
    );

    expect(answer.unwrap().decision.message).toBe(REPLY.message);
    expect(offered.at(0)).toStrictEqual(["lookup", DECISION_TOOL]);
    expect(offered.at(-1)).toStrictEqual([DECISION_TOOL]);
  });

  it("refuses output that isn't a decision, and keeps what the call cost", async () => {
    const answer = await decideWith(modelAnsweringInvalidly());

    expect(answer.isErr() && answer.error).toMatchObject({
      _tag: "InvalidDecision",
      usage: { model: "fake/decider", ...FAKE_USAGE, costUsd: FAKE_COST_USD },
    });
  });

  it("reports a provider failure", async () => {
    const answer = await decideWith(failingModel());

    expect(answer.isErr() && answer.error).toMatchObject({
      _tag: "ModelCallFailed",
      message: "provider is down",
      usage: null,
    });
  });

  it("keeps what the finished tool step cost when the timeout aborts the next one", async () => {
    const answer = await decideWithLookup(
      modelCallingToolThenHanging("lookup", {}),
      50
    );

    expect(answer.isErr() && answer.error).toMatchObject({
      _tag: "RunTimedOut",
      usage: { model: "fake/tool-user", ...FAKE_USAGE, costUsd: FAKE_COST_USD },
    });
  });

  it("aborts a model call that outlives the timeout, with no usage", async () => {
    const answer = await decideWith(hangingModel(), 50);

    expect(answer.isErr() && answer.error).toMatchObject({
      _tag: "RunTimedOut",
      message: "Aborted after 50 ms without a decision",
      usage: null,
    });
  });
});
