import { Readability } from "@mozilla/readability";
import { Result } from "better-result";
import { DOMParser } from "linkedom";
import TurndownService from "turndown";
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";

import { KnowledgeSourceUnsupported } from "./errors.ts";

export const MAX_TITLE_LENGTH = 200;

const UPLOAD_KINDS = {
  pdf: "pdf",
  md: "markdown",
  markdown: "markdown",
  txt: "text",
} as const;

type UploadKind = (typeof UPLOAD_KINDS)[keyof typeof UPLOAD_KINDS];

const parsedPageSchema = z.object({
  title: z.string(),
  body: z.object({ innerHTML: z.string() }),
});

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
});

turndown.remove(["script", "style", "noscript", "iframe", "form"]);

export const normalizeText = (text: string) =>
  text
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();

export const shortTitle = (title: string) =>
  title.replaceAll(/\s+/gu, " ").trim().slice(0, MAX_TITLE_LENGTH);

export const pageToMarkdown = (html: string, url: URL) => {
  const document = new DOMParser().parseFromString(html, "text/html");
  const page = parsedPageSchema.parse(document);
  const article = new Readability(document).parse();
  const content = article?.content ?? page.body.innerHTML;
  const title = shortTitle(article?.title ?? page.title);

  return {
    title: title.length > 0 ? title : url.hostname,
    body: normalizeText(turndown.turndown(content)),
  };
};

const extensionOf = (fileName: string) =>
  fileName.includes(".")
    ? (fileName.split(".").at(-1)?.toLowerCase() ?? "")
    : "";

const isUploadExtension = (
  extension: string
): extension is keyof typeof UPLOAD_KINDS => extension in UPLOAD_KINDS;

export const uploadKindOf = (
  fileName: string
): Result<UploadKind, KnowledgeSourceUnsupported> => {
  const extension = extensionOf(fileName);

  return isUploadExtension(extension)
    ? Result.ok(UPLOAD_KINDS[extension])
    : Result.err(
        new KnowledgeSourceUnsupported({
          message: "Upload a PDF, Markdown (.md), or plain text (.txt) file",
        })
      );
};

export const titleFromFileName = (fileName: string) => {
  const extension = extensionOf(fileName);

  const stem =
    extension.length > 0
      ? fileName.slice(0, -(extension.length + 1))
      : fileName;

  const title = shortTitle(stem.replaceAll(/[_-]+/gu, " "));

  return title.length > 0 ? title : "Uploaded document";
};

const pdfText = async (bytes: Uint8Array) => {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });

  return text;
};

export const fileToText = async (kind: UploadKind, bytes: Uint8Array) =>
  kind === "pdf"
    ? await Result.tryPromise({
        try: async () => normalizeText(await pdfText(bytes)),
        catch: () =>
          new KnowledgeSourceUnsupported({
            message: "The PDF couldn't be read",
          }),
      })
    : Result.ok(normalizeText(new TextDecoder().decode(bytes)));
