import { Result } from "better-result";
import { z } from "zod";

import type { ToolHttpClient } from "../tools/http.ts";
import { checkEndpoint } from "../tools/policy.ts";
import {
  KnowledgeSourceNotAllowed,
  KnowledgeSourceUnreachable,
  KnowledgeSourceUnsupported,
} from "./errors.ts";

export const PAGE_TIMEOUT_MS = 15_000;

export const MAX_PAGE_BYTES = 2 * 1024 * 1024;

export const MAX_REDIRECTS = 3;

const HTML_TYPES = ["text/html", "application/xhtml+xml"];

type PageError =
  | KnowledgeSourceNotAllowed
  | KnowledgeSourceUnreachable
  | KnowledgeSourceUnsupported;

export interface FetchedPage {
  url: URL;
  html: string;
}

const tooLarge = () =>
  new KnowledgeSourceUnsupported({
    message: `The page is larger than ${String(MAX_PAGE_BYTES / 1024 / 1024)} MB`,
  });

const readCapped = async (
  body: ReadableStream<Uint8Array> | null
): Promise<Result<Uint8Array, KnowledgeSourceUnsupported>> => {
  const chunks: Uint8Array[] = [];
  let bytes = 0;

  if (body === null) {
    return Result.ok(new Uint8Array());
  }

  for await (const chunk of body) {
    bytes += chunk.byteLength;

    if (bytes > MAX_PAGE_BYTES) {
      return Result.err(tooLarge());
    }

    chunks.push(chunk);
  }

  return Result.ok(Buffer.concat(chunks));
};

const charsetOf = (contentType: string) =>
  /charset=(?<charset>[^;]+)/iu.exec(contentType)?.groups?.charset?.trim() ??
  "utf-8";

const decode = (bytes: Uint8Array, contentType: string) => {
  const decoded = Result.try(() =>
    new TextDecoder(charsetOf(contentType)).decode(bytes)
  );

  return decoded.isOk() ? decoded.value : new TextDecoder().decode(bytes);
};

const unreachable = (url: URL, reason: string) =>
  new KnowledgeSourceUnreachable({
    message: `${url.hostname} couldn't be read: ${reason}`,
  });

const failureReasonSchema = z.union([
  z
    .object({ cause: z.instanceof(Error) })
    .transform(({ cause }) => cause.message),
  z.instanceof(Error).transform(({ message }) => message),
  z.unknown().transform(() => "unknown error"),
]);

const requestPage = async (
  http: ToolHttpClient,
  url: URL,
  signal: AbortSignal
) =>
  await Result.tryPromise({
    try: async () =>
      await http.fetch(url, {
        redirect: "manual",
        headers: { accept: "text/html,application/xhtml+xml" },
        signal,
      }),
    catch: (failure) =>
      unreachable(
        url,
        signal.aborted
          ? `no answer within ${String(PAGE_TIMEOUT_MS / 1000)} seconds`
          : failureReasonSchema.parse(failure)
      ),
  });

const checkPageUrl = (url: string, http: ToolHttpClient) =>
  checkEndpoint(url, http.allowPrivateEndpoints).mapError(
    () =>
      new KnowledgeSourceNotAllowed({
        message: "Import from a public https address",
      })
  );

const readPage = async (
  http: ToolHttpClient,
  address: string,
  signal: AbortSignal,
  redirectsLeft: number
): Promise<Result<FetchedPage, PageError>> => {
  const checked = checkPageUrl(address, http);

  if (checked.isErr()) {
    return Result.err(checked.error);
  }

  const url = checked.value;
  const response = await requestPage(http, url, signal);

  if (response.isErr()) {
    return Result.err(response.error);
  }

  const { status, headers, body } = response.value;
  const location = headers.get("location");

  if (status >= 300 && status < 400 && location !== null) {
    return redirectsLeft > 0
      ? await readPage(
          http,
          new URL(location, url).href,
          signal,
          redirectsLeft - 1
        )
      : Result.err(
          unreachable(url, `more than ${String(MAX_REDIRECTS)} redirects`)
        );
  }

  if (status < 200 || status >= 300) {
    return Result.err(unreachable(url, `it answered ${String(status)}`));
  }

  const contentType = headers.get("content-type") ?? "";

  if (!HTML_TYPES.some((type) => contentType.toLowerCase().includes(type))) {
    return Result.err(
      new KnowledgeSourceUnsupported({
        message: "The address isn't a web page. Upload a file instead.",
      })
    );
  }

  const bytes = await readCapped(body);

  return bytes.map((value) => ({ url, html: decode(value, contentType) }));
};

export const fetchPage = async (
  http: ToolHttpClient,
  address: string,
  signal: AbortSignal
) => await readPage(http, address, signal, MAX_REDIRECTS);
