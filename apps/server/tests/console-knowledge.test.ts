import {
  businessesTable,
  knowledgeDocumentsTable,
  qaEntriesTable,
} from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const KNOWLEDGE_LIMIT = 100_000;

const createBusiness = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Rumah Rapi" })
    .returning();

  return { business, client: await consoleClientFor(business.id) };
};

describe("the console's knowledge", () => {
  afterAll(async () => {
    await close();
  });

  describe("the console's Knowledge documents", () => {
    it("adds Knowledge documents and lists them with their sections and the Business's usage", async () => {
      const { client } = await createBusiness();

      await expect(client.console.knowledge.list()).resolves.toStrictEqual({
        documents: [],
        qaEntries: [],
        characters: 0,
        limit: KNOWLEDGE_LIMIT,
      });

      const returns = await client.console.knowledge.create({
        title: "Returns",
        body: "## Returns\n30 days.\n\n## Refunds\nTo the original card.",
      });

      const shipping = await client.console.knowledge.create({
        title: "Shipping",
        body: "  ## Couriers\nJNE and SiCepat.  ",
      });

      expect(returns).toMatchObject({
        title: "Returns",
        origin: "manual",
        sections: ["Returns", "Refunds"],
        characters: 53,
      });
      expect(shipping.body).toBe("## Couriers\nJNE and SiCepat.");

      const { body: _returnsBody, ...returnsSummary } = returns;
      const { body: _shippingBody, ...shippingSummary } = shipping;

      await expect(client.console.knowledge.list()).resolves.toStrictEqual({
        documents: [returnsSummary, shippingSummary],
        qaEntries: [],
        characters: returns.characters + shipping.characters,
        limit: KNOWLEDGE_LIMIT,
      });
    });

    it("edits and removes a Knowledge document", async () => {
      const { business, client } = await createBusiness();

      const returns = await client.console.knowledge.create({
        title: "Returns",
        body: "## Returns\n30 days.",
      });

      const shipping = await client.console.knowledge.create({
        title: "Shipping",
        body: "## Couriers\nJNE and SiCepat.",
      });

      const edited = await client.console.knowledge.update({
        knowledgeDocumentId: returns.knowledgeDocumentId,
        title: "Returns and refunds",
        body: "## Returns\n14 days.",
      });

      expect(edited).toMatchObject({
        title: "Returns and refunds",
        body: "## Returns\n14 days.",
        sections: ["Returns"],
      });
      await expect(
        client.console.knowledge.get({
          knowledgeDocumentId: returns.knowledgeDocumentId,
        })
      ).resolves.toStrictEqual(edited);

      await client.console.knowledge.remove({
        knowledgeDocumentId: shipping.knowledgeDocumentId,
      });

      await expect(
        db
          .select({ title: knowledgeDocumentsTable.title })
          .from(knowledgeDocumentsTable)
          .where(eq(knowledgeDocumentsTable.businessId, business.id))
      ).resolves.toStrictEqual([{ title: "Returns and refunds" }]);
    });

    it("refuses a Knowledge document that would take the Business past the Knowledge limit", async () => {
      const { client } = await createBusiness();

      const full = await client.console.knowledge.create({
        title: "Everything",
        body: "x".repeat(KNOWLEDGE_LIMIT - 10),
      });

      await expect(
        client.console.knowledge.create({ title: "More", body: "y".repeat(11) })
      ).rejects.toMatchObject({
        code: "KNOWLEDGE_LIMIT_REACHED",
        data: { limit: KNOWLEDGE_LIMIT, characters: KNOWLEDGE_LIMIT + 1 },
      });

      await expect(
        client.console.knowledge.update({
          knowledgeDocumentId: full.knowledgeDocumentId,
          title: "Everything",
          body: "x".repeat(KNOWLEDGE_LIMIT),
        })
      ).resolves.toMatchObject({ characters: KNOWLEDGE_LIMIT });
    });

    it("never shows, edits, or removes another Business's Knowledge document", async () => {
      const owner = await createBusiness();
      const other = await createBusiness();

      const { knowledgeDocumentId } =
        await owner.client.console.knowledge.create({
          title: "Returns",
          body: "## Returns\n30 days.",
        });

      await expect(
        other.client.console.knowledge.get({ knowledgeDocumentId })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_DOCUMENT_NOT_FOUND" });
      await expect(
        other.client.console.knowledge.update({
          knowledgeDocumentId,
          title: "Mine",
          body: "## Returns\nNever.",
        })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_DOCUMENT_NOT_FOUND" });
      await expect(
        other.client.console.knowledge.remove({ knowledgeDocumentId })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_DOCUMENT_NOT_FOUND" });
      await expect(
        owner.client.console.knowledge.get({ knowledgeDocumentId })
      ).resolves.toMatchObject({ body: "## Returns\n30 days." });
    });
  });

  describe("the console's Q&A entries", () => {
    it("adds, edits, and removes Q&A entries, which count toward the Knowledge limit", async () => {
      const { business, client } = await createBusiness();

      const created = await client.console.qaEntries.create({
        question: " Do you ship abroad? ",
        answer: "Only to Singapore and Malaysia.",
      });

      const edited = await client.console.qaEntries.update({
        qaEntryId: created.qaEntryId,
        question: "Do you ship abroad?",
        answer: "Only to Singapore.",
      });

      await expect(client.console.knowledge.list()).resolves.toMatchObject({
        qaEntries: [edited],
        characters: "Do you ship abroad?".length + "Only to Singapore.".length,
      });

      await client.console.qaEntries.remove({ qaEntryId: created.qaEntryId });

      await expect(
        db
          .select({ id: qaEntriesTable.id })
          .from(qaEntriesTable)
          .where(eq(qaEntriesTable.businessId, business.id))
      ).resolves.toStrictEqual([]);
    });

    it("refuses a Q&A entry past the Knowledge limit, and another Business's entry", async () => {
      const owner = await createBusiness();
      const other = await createBusiness();

      await owner.client.console.knowledge.create({
        title: "Everything",
        body: "x".repeat(KNOWLEDGE_LIMIT - 5),
      });

      await expect(
        owner.client.console.qaEntries.create({
          question: "Why?",
          answer: "Because.",
        })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_LIMIT_REACHED" });

      const { qaEntryId } = await other.client.console.qaEntries.create({
        question: "Why?",
        answer: "Yes.",
      });

      await expect(
        owner.client.console.qaEntries.remove({ qaEntryId })
      ).rejects.toMatchObject({ code: "QA_ENTRY_NOT_FOUND" });
    });
  });
});
