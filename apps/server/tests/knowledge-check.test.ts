import { businessesTable, knowledgeChecksTable } from "@tuntas/db";
import type { BusinessId } from "@tuntas/db";
import { MockLanguageModelV4 } from "ai/test";
import { and, eq, sql } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import type { ModelWarning } from "../src/modules/knowledge/check-policy.ts";
import { runKnowledgeCheck } from "../src/modules/knowledge/check-service.ts";
import { failingModel, FAKE_USAGE, generated } from "./fake-model.ts";
import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const RETURNS_CONFLICT: ModelWarning = {
  kind: "conflict",
  refs: ["D1", "D2"],
  passage: "Returns within 14 days. / Returns within 7 days.",
  reason: "The return window is 14 days in one document and 7 in the other.",
};

const modelFinding = (warnings: ModelWarning[]) =>
  new MockLanguageModelV4({
    modelId: "fake/checker",
    doGenerate: generated(JSON.stringify({ warnings })),
  });

const depsWith = (model: MockLanguageModelV4) => ({
  db,
  model,
  settings: { timeoutMs: 5000, retryDelaysMs: [60_000] },
});

const createBusiness = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Rumah Rapi" })
    .returning();

  return { business, client: await consoleClientFor(business.id) };
};

const makeDue = async (businessId: BusinessId) => {
  await db
    .update(knowledgeChecksTable)
    .set({ dueAt: sql`now()` })
    .where(
      and(
        eq(knowledgeChecksTable.businessId, businessId),
        eq(knowledgeChecksTable.status, "pending")
      )
    );
};

const checkNow = async (businessId: BusinessId, model: MockLanguageModelV4) => {
  await makeDue(businessId);

  return await runKnowledgeCheck(
    depsWith(model),
    businessId,
    new AbortController().signal
  );
};

const checksOf = async (businessId: BusinessId) =>
  await db.query.knowledgeChecksTable.findMany({
    where: { businessId },
    orderBy: { createdAt: "asc" },
  });

const createConflictingDocuments = async (
  client: Awaited<ReturnType<typeof createBusiness>>["client"]
) => {
  const policy = await client.console.knowledge.create({
    title: "Return policy",
    body: "## Returns\nReturns within 14 days.",
  });

  const faq = await client.console.knowledge.create({
    title: "FAQ",
    body: "## Returns\nReturns within 7 days.",
  });

  return { policy, faq };
};

describe("knowledge checks", () => {
  afterAll(async () => {
    await close();
  });

  describe("scheduling", () => {
    it("keeps one pending check per Business after many changes, due a minute after the last one", async () => {
      const { business, client } = await createBusiness();

      await createConflictingDocuments(client);
      await client.console.qaEntries.create({
        question: "Do you ship abroad?",
        answer: "No.",
      });

      const checks = await checksOf(business.id);

      expect(checks.map(({ status }) => status)).toStrictEqual(["pending"]);
      expect(checks[0].dueAt.getTime()).toBeGreaterThan(Date.now() + 50_000);
      await expect(
        runKnowledgeCheck(
          depsWith(modelFinding([])),
          business.id,
          new AbortController().signal
        )
      ).resolves.toBe("not_due");
    });
  });

  describe("warnings", () => {
    it("shows a conflict between two documents on both, with the check's usage recorded", async () => {
      const { business, client } = await createBusiness();
      const { policy, faq } = await createConflictingDocuments(client);

      await expect(
        checkNow(business.id, modelFinding([RETURNS_CONFLICT]))
      ).resolves.toBe("succeeded");

      const knowledge = await client.console.knowledge.list();

      expect(knowledge.check).toMatchObject({ status: "succeeded" });
      expect(knowledge.warnings).toMatchObject([
        {
          kind: "conflict",
          passage: RETURNS_CONFLICT.passage,
          reason: RETURNS_CONFLICT.reason,
          sources: [
            {
              kind: "knowledge_document",
              knowledgeDocumentId: policy.knowledgeDocumentId,
              title: "Return policy",
            },
            {
              kind: "knowledge_document",
              knowledgeDocumentId: faq.knowledgeDocumentId,
              title: "FAQ",
            },
          ],
        },
      ]);

      const [check] = await checksOf(business.id);

      expect(check).toMatchObject({
        status: "succeeded",
        model: "fake/checker",
        inputTokens: FAKE_USAGE.inputTokens,
        outputTokens: FAKE_USAGE.outputTokens,
        error: null,
      });
    });

    it("names Q&A entries and drops refs the knowledge doesn't have", async () => {
      const { business, client } = await createBusiness();

      await client.console.knowledge.create({
        title: "Return policy",
        body: "## Returns\nReturns within 14 days.",
      });

      const entry = await client.console.qaEntries.create({
        question: "Can I return a sale item?",
        answer: "It depends.",
      });

      await checkNow(
        business.id,
        modelFinding([
          {
            kind: "unclear",
            refs: ["q1", "D9"],
            passage: "It depends.",
            reason: "Say what a sale item return depends on.",
          },
          {
            kind: "outdated",
            refs: ["D7"],
            passage: "Promo until 2024.",
            reason: "The promotion ended.",
          },
        ])
      );

      const { warnings } = await client.console.knowledge.list();

      expect(warnings).toMatchObject([
        {
          kind: "unclear",
          sources: [
            {
              kind: "qa_entry",
              qaEntryId: entry.qaEntryId,
              question: "Can I return a sale item?",
            },
          ],
        },
      ]);
    });

    it("replaces the warnings with each check's findings", async () => {
      const { business, client } = await createBusiness();

      await createConflictingDocuments(client);
      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));
      await client.console.knowledge.create({
        title: "Shipping",
        body: "## Couriers\nJNE.",
      });
      await checkNow(business.id, modelFinding([]));

      await expect(client.console.knowledge.list()).resolves.toMatchObject({
        warnings: [],
      });
    });

    it("drops a removed document's warnings at once", async () => {
      const { business, client } = await createBusiness();
      const { faq } = await createConflictingDocuments(client);

      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));
      await client.console.knowledge.remove({
        knowledgeDocumentId: faq.knowledgeDocumentId,
      });

      await expect(client.console.knowledge.list()).resolves.toMatchObject({
        check: { status: "pending" },
        warnings: [],
      });
    });
  });

  describe("dismissal", () => {
    it("keeps a dismissed warning hidden while its sources stay the same", async () => {
      const { business, client } = await createBusiness();

      await createConflictingDocuments(client);
      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));

      const { warnings } = await client.console.knowledge.list();
      await client.console.knowledge.dismissWarning({
        knowledgeWarningId: warnings[0].knowledgeWarningId,
      });
      await client.console.qaEntries.create({
        question: "Do you ship abroad?",
        answer: "No.",
      });
      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));

      await expect(client.console.knowledge.list()).resolves.toMatchObject({
        warnings: [],
      });
    });

    it("raises a dismissed warning again once one of its sources changes", async () => {
      const { business, client } = await createBusiness();
      const { faq } = await createConflictingDocuments(client);

      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));

      const { warnings } = await client.console.knowledge.list();
      await client.console.knowledge.dismissWarning({
        knowledgeWarningId: warnings[0].knowledgeWarningId,
      });
      await client.console.knowledge.update({
        knowledgeDocumentId: faq.knowledgeDocumentId,
        title: "FAQ",
        body: "## Returns\nReturns within 10 days.",
      });
      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));

      const after = await client.console.knowledge.list();

      expect(after.warnings).toHaveLength(1);
      expect(after.warnings[0].knowledgeWarningId).not.toBe(
        warnings[0].knowledgeWarningId
      );
    });

    it("answers KNOWLEDGE_WARNING_NOT_FOUND for another Business's warning", async () => {
      const owner = await createBusiness();
      const other = await createBusiness();

      await createConflictingDocuments(owner.client);
      await checkNow(owner.business.id, modelFinding([RETURNS_CONFLICT]));

      const { warnings } = await owner.client.console.knowledge.list();

      await expect(
        other.client.console.knowledge.dismissWarning({
          knowledgeWarningId: warnings[0].knowledgeWarningId,
        })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_WARNING_NOT_FOUND" });
    });
  });

  describe("failures", () => {
    it("retries a failed check, then gives up and keeps the last warnings", async () => {
      const { business, client } = await createBusiness();

      await createConflictingDocuments(client);
      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));
      await client.console.knowledge.create({
        title: "Shipping",
        body: "## Couriers\nJNE.",
      });

      await expect(checkNow(business.id, failingModel())).resolves.toBe(
        "retrying"
      );
      await expect(checkNow(business.id, failingModel())).resolves.toBe(
        "failed"
      );

      const knowledge = await client.console.knowledge.list();

      expect(knowledge.check).toMatchObject({ status: "failed" });
      expect(knowledge.warnings).toHaveLength(1);

      const checks = await checksOf(business.id);

      expect(
        checks.map(({ status, attempts, error }) => ({
          status,
          attempts,
          failedOn: error?.split(":")[0] ?? null,
        }))
      ).toStrictEqual([
        { status: "succeeded", attempts: 1, failedOn: null },
        { status: "failed", attempts: 2, failedOn: "ModelCallFailed" },
      ]);
    });

    it("skips the model when the Business has no knowledge", async () => {
      const { business, client } = await createBusiness();
      const { policy, faq } = await createConflictingDocuments(client);

      await checkNow(business.id, modelFinding([RETURNS_CONFLICT]));
      await client.console.knowledge.remove({
        knowledgeDocumentId: policy.knowledgeDocumentId,
      });
      await client.console.knowledge.remove({
        knowledgeDocumentId: faq.knowledgeDocumentId,
      });

      await expect(checkNow(business.id, failingModel())).resolves.toBe(
        "succeeded"
      );
    });
  });
});
