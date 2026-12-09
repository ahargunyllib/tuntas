import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";

import { Result } from "better-result";
import { Agent, fetch } from "undici";
import { z } from "zod";

import type { SecretHeader } from "./credentials.ts";
import {
  checkEndpoint,
  CUSTOMER_REF_HEADER,
  cutText,
  isPublicAddress,
  MAX_RESULT_CHARACTERS,
  TOOL_CALL_TIMEOUT_MS,
} from "./policy.ts";
import type { ToolInputValues } from "./policy.ts";

const MAX_RESPONSE_BYTES = 256 * 1024;

const requestBodySchema = z
  .string()
  .nullish()
  .transform((body) => body ?? null);

export interface HttpToolRequest {
  endpoint: string;
  input: ToolInputValues;
  secretHeaders: SecretHeader[];
  idempotencyKey: string | null;
  customerRef: string | null;
}

export interface HttpToolResponse {
  outcome: "succeeded" | "failed";
  httpStatus: number | null;
  result: string;
}

const nonPublicAddressError = (hostname: string) =>
  Object.assign(new Error(`${hostname} resolves to a non-public address`), {
    code: "ENOTFOUND",
  });

const ipFamilySchema = z.union([
  z.literal("IPv4").transform(() => 4),
  z.literal("IPv6").transform(() => 6),
  z.number(),
  z.undefined().transform(() => 0),
]);

const lookupPublicAddresses = async (
  hostname: string,
  family: z.input<typeof ipFamilySchema>
): Promise<Result<LookupAddress[], Error>> => {
  const resolved = await Result.tryPromise({
    try: async () =>
      await lookup(hostname, {
        all: true,
        family: ipFamilySchema.parse(family),
      }),
    catch: (cause) =>
      z.instanceof(Error).safeParse(cause).data ??
      new Error(`Couldn't resolve ${hostname}`),
  });

  return resolved.andThen((addresses) =>
    addresses.length > 0 &&
    addresses.every(({ address }) => isPublicAddress(address))
      ? Result.ok(addresses)
      : Result.err(nonPublicAddressError(hostname))
  );
};

const publicOnlyLookup: LookupFunction = (hostname, options, respond) => {
  void (async () => {
    const resolved = await lookupPublicAddresses(hostname, options.family);

    if (resolved.isErr()) {
      respond(resolved.error, "", 0);

      return;
    }

    if (options.all === true) {
      respond(null, resolved.value);

      return;
    }

    const [first] = resolved.value;
    respond(null, first.address, first.family);
  })();
};

const readCapped = async (body: ReadableStream<Uint8Array> | null) => {
  if (body === null) {
    return "";
  }

  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;

  for await (const chunk of body) {
    bytes += chunk.byteLength;
    text += decoder.decode(chunk, { stream: true });

    if (bytes >= MAX_RESPONSE_BYTES) {
      break;
    }
  }

  return text + decoder.decode();
};

const failureText = (cause: unknown, timedOut: boolean) => {
  if (timedOut) {
    return `The tool didn't answer within ${TOOL_CALL_TIMEOUT_MS / 1000} seconds`;
  }

  const error = z.instanceof(Error).safeParse(cause).data;

  const reason = z.object({ cause: z.instanceof(Error) }).safeParse(error).data
    ?.cause.message;

  return `The tool call failed: ${reason ?? error?.message ?? "unknown error"}`;
};

export const toolRequestHeaders = ({
  secretHeaders,
  idempotencyKey,
  customerRef,
}: Pick<HttpToolRequest, "secretHeaders" | "idempotencyKey" | "customerRef">): [
  string,
  string,
][] => [
  ...secretHeaders.map(({ name, value }): [string, string] => [name, value]),
  ...(idempotencyKey === null
    ? []
    : [["idempotency-key", idempotencyKey] satisfies [string, string]]),
  ...(customerRef === null
    ? []
    : [[CUSTOMER_REF_HEADER, customerRef] satisfies [string, string]]),
];

export type ToolFetch = (
  url: string | URL,
  init?: RequestInit
) => Promise<Response>;

export interface ToolHttpClient extends AsyncDisposable {
  allowPrivateEndpoints: boolean;
  fetch: ToolFetch;
  call: (
    request: HttpToolRequest,
    signal: AbortSignal
  ) => Promise<HttpToolResponse>;
}

export const createToolHttpClient = (
  allowPrivateEndpoints: boolean
): ToolHttpClient => {
  const dispatcher = new Agent(
    allowPrivateEndpoints ? {} : { connect: { lookup: publicOnlyLookup } }
  );

  return {
    allowPrivateEndpoints,
    fetch: async (url, init = {}) => {
      const endpoint = checkEndpoint(url.toString(), allowPrivateEndpoints);

      if (endpoint.isErr()) {
        throw endpoint.error;
      }

      const response = await fetch(endpoint.value, {
        method: init.method ?? "GET",
        headers: [...new Headers(init.headers).entries()],
        body: requestBodySchema.parse(init.body),
        signal: init.signal ?? null,
        redirect: init.redirect === "manual" ? "manual" : "error",
        dispatcher,
      });

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: [...response.headers.entries()],
      });
    },
    call: async (request, signal) => {
      const endpoint = checkEndpoint(request.endpoint, allowPrivateEndpoints);

      if (endpoint.isErr()) {
        return {
          outcome: "failed",
          httpStatus: null,
          result: endpoint.error.message,
        };
      }

      const timeout = AbortSignal.timeout(TOOL_CALL_TIMEOUT_MS);

      const headers: [string, string][] = [
        ...toolRequestHeaders(request),
        ["content-type", "application/json"],
        ["accept", "application/json"],
      ];

      const answered = await Result.tryPromise({
        try: async (): Promise<HttpToolResponse> => {
          const response = await fetch(endpoint.value, {
            method: "POST",
            headers,
            body: JSON.stringify(request.input),
            redirect: "error",
            dispatcher,
            signal: AbortSignal.any([signal, timeout]),
          });

          return {
            outcome: response.ok ? "succeeded" : "failed",
            httpStatus: response.status,
            result: cutText(
              await readCapped(response.body),
              MAX_RESULT_CHARACTERS
            ),
          };
        },
        catch: (cause) => failureText(cause, timeout.aborted),
      });

      return answered.isOk()
        ? answered.value
        : { outcome: "failed", httpStatus: null, result: answered.error };
    },
    [Symbol.asyncDispose]: async () => {
      await dispatcher.close();
    },
  };
};
