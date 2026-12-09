import { once } from "node:events";
import { createServer } from "node:http";

import { businessesTable } from "@tuntas/db";
import { initLogger } from "evlog";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { importKnowledgeFromUrl } from "../src/modules/knowledge/service.ts";
import { createToolHttpClient } from "../src/modules/tools/http.ts";
import { createHarness } from "./harness.ts";
import { pdfWithText } from "./pdf-fixture.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const RETURNS_PAGE = `<!doctype html>
<html>
  <head><title>Returns | Rumah Rapi</title><script>trackVisitor()</script></head>
  <body>
    <nav><a href="/">Home</a> <a href="/shop">Shop</a></nav>
    <article>
      <h1>Returns and refunds</h1>
      <p>We want you to love every piece you buy from Rumah Rapi. If something isn't right, you can send it back to us within the return window described below, and we'll make it right as quickly as we can.</p>
      <h2>Return window</h2>
      <p>Unused items can be returned within 14 days of delivery. Pack the item in its original box, include the order number, and drop it at any JNE counter. We cover the return shipping for damaged items.</p>
      <h2>Refunds</h2>
      <p>Refunds go back to the original payment method within 5 working days after we receive the item. Bank transfers can take one more working day to show up in your account.</p>
    </article>
    <footer>© Rumah Rapi</footer>
  </body>
</html>`;

interface StubPage {
  status: number;
  headers: Record<string, string>;
  body: string;
}

const PAGES = new Map<string, StubPage>([
  [
    "/returns",
    {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
      body: RETURNS_PAGE,
    },
  ],
  [
    "/old-returns",
    { status: 301, headers: { location: "/returns" }, body: "" },
  ],
  ["/loop", { status: 302, headers: { location: "/loop" }, body: "" }],
  [
    "/price-list.json",
    {
      status: 200,
      headers: { "content-type": "application/json" },
      body: "{}",
    },
  ],
]);

const NOT_FOUND: StubPage = {
  status: 404,
  headers: { "content-type": "text/html" },
  body: "<p>Not found</p>",
};

const site = createServer((request, response) => {
  const page = PAGES.get(request.url ?? "") ?? NOT_FOUND;

  response.writeHead(page.status, page.headers);
  response.end(page.body);
});

const siteUrl = (path: string) =>
  `http://127.0.0.1:${String(z.object({ port: z.number() }).parse(site.address()).port)}${path}`;

const createBusiness = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Rumah Rapi" })
    .returning();

  return { business, client: await consoleClientFor(business.id) };
};

describe("importing knowledge", () => {
  beforeAll(async () => {
    site.listen(0, "127.0.0.1");
    await once(site, "listening");
  });

  afterAll(async () => {
    site.close();
    await close();
  });

  describe("from a website URL", () => {
    it("stores the page's main text as a Markdown Knowledge document", async () => {
      const { client } = await createBusiness();

      const imported = await client.console.knowledge.importUrl({
        url: siteUrl("/returns"),
      });

      expect(imported).toMatchObject({
        title: "Returns | Rumah Rapi",
        origin: "url",
        sourceUrl: siteUrl("/returns"),
        fileName: null,
        sections: ["Returns and refunds", "Return window", "Refunds"],
      });
      expect(imported.body).toContain(
        "Unused items can be returned within 14 days of delivery."
      );
      expect(imported.body).not.toMatch(/trackVisitor|Home|©/u);
    });

    it("follows a redirect and records the address it landed on", async () => {
      const { client } = await createBusiness();

      await expect(
        client.console.knowledge.importUrl({ url: siteUrl("/old-returns") })
      ).resolves.toMatchObject({ sourceUrl: siteUrl("/returns") });
    });

    it("refuses an address that redirects too often, isn't a page, or fails", async () => {
      const { client } = await createBusiness();

      await expect(
        client.console.knowledge.importUrl({ url: siteUrl("/loop") })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_SOURCE_UNREACHABLE" });
      await expect(
        client.console.knowledge.importUrl({ url: siteUrl("/price-list.json") })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_SOURCE_UNSUPPORTED" });
      await expect(
        client.console.knowledge.importUrl({ url: siteUrl("/missing") })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_SOURCE_UNREACHABLE" });
    });

    it("never fetches a private address when the endpoint rules are on", async () => {
      const { business } = await createBusiness();
      await using http = createToolHttpClient(false);

      const imported = await importKnowledgeFromUrl(
        db,
        http,
        business.id,
        siteUrl("/returns"),
        new AbortController().signal
      );

      expect(imported.isErr() && imported.error._tag).toBe(
        "KnowledgeSourceNotAllowed"
      );
    });
  });

  describe("from an uploaded file", () => {
    it("stores a Markdown file's text, titled after the file", async () => {
      const { client } = await createBusiness();

      const imported = await client.console.knowledge.upload({
        file: new File(
          ["## Delivery\r\nJNE and SiCepat.\n\n\n\n## Returns\n14 days.  "],
          "delivery_and-returns.md",
          { type: "text/markdown" }
        ),
      });

      expect(imported).toMatchObject({
        title: "delivery and returns",
        origin: "upload",
        fileName: "delivery_and-returns.md",
        sourceUrl: null,
        body: "## Delivery\nJNE and SiCepat.\n\n## Returns\n14 days.",
      });
    });

    it("stores the text of a PDF", async () => {
      const { client } = await createBusiness();

      const imported = await client.console.knowledge.upload({
        file: new File(
          [pdfWithText(["Warranty", "Every sofa has a 2-year warranty."])],
          "warranty.pdf",
          { type: "application/pdf" }
        ),
      });

      expect(imported.body).toContain("Every sofa has a 2-year warranty.");
    });

    it("refuses a file type it can't read and a file without text", async () => {
      const { client } = await createBusiness();

      await expect(
        client.console.knowledge.upload({
          file: new File(["PK"], "policies.docx"),
        })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_SOURCE_UNSUPPORTED" });
      await expect(
        client.console.knowledge.upload({
          file: new File(["  \n\n "], "empty.txt", { type: "text/plain" }),
        })
      ).rejects.toMatchObject({ code: "KNOWLEDGE_SOURCE_EMPTY" });
    });
  });
});
