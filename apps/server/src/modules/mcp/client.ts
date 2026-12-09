import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { toolInputSchemaSchema } from "@tuntas/contracts";
import type { ToolInputSchemaDefinition } from "@tuntas/db";
import { Result } from "better-result";
import { z } from "zod";

import type { HttpToolResponse, ToolHttpClient } from "../tools/http.ts";
import {
  cutText,
  MAX_RESULT_CHARACTERS,
  TOOL_CALL_TIMEOUT_MS,
} from "../tools/policy.ts";
import type { ToolInputValues } from "../tools/policy.ts";

const CLIENT_INFO = { name: "tuntas", version: "0.1.0" };

const MAX_LISTED_PAGES = 10;

export interface McpConnection {
  url: string;
  headers: [string, string][];
}

export interface ListedMcpTool {
  name: string;
  description: string;
  inputSchema: ToolInputSchemaDefinition | null;
}

const listToolsPageSchema = z.object({
  tools: z.array(
    z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      inputSchema: z
        .unknown()
        .transform(
          (inputSchema) =>
            toolInputSchemaSchema.safeParse(inputSchema).data ?? null
        ),
    })
  ),
  nextCursor: z.string().optional(),
});

const callToolResultSchema = z.object({
  content: z
    .array(z.object({ type: z.string(), text: z.string().optional() }))
    .default([]),
  isError: z.boolean().optional(),
});

const errorMessage = (cause: unknown) =>
  z.instanceof(Error).safeParse(cause).data?.message ?? "unknown error";

const withClient = async <Value>(
  http: ToolHttpClient,
  { url, headers }: McpConnection,
  signal: AbortSignal,
  work: (client: Client, options: { signal: AbortSignal }) => Promise<Value>
): Promise<Result<Value, string>> => {
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(TOOL_CALL_TIMEOUT_MS),
  ]);

  const client = new Client(CLIENT_INFO);

  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers, signal: deadline },
    fetch: http.fetch,
  });

  const done = await Result.tryPromise({
    try: async () => {
      await client.connect(transport, { signal: deadline });

      return await work(client, { signal: deadline });
    },
    catch: (cause) =>
      deadline.aborted
        ? `The MCP server didn't answer within ${TOOL_CALL_TIMEOUT_MS / 1000} seconds`
        : `The MCP server failed: ${errorMessage(cause)}`,
  });

  await Result.tryPromise(async () => {
    await client.close();
  });

  return done;
};

export const listMcpTools = async (
  http: ToolHttpClient,
  connection: McpConnection,
  signal: AbortSignal
): Promise<Result<ListedMcpTool[], string>> =>
  await withClient(http, connection, signal, async (client, options) => {
    const listFrom = async (
      cursor: string | undefined,
      page: number
    ): Promise<ListedMcpTool[]> => {
      const { tools, nextCursor } = listToolsPageSchema.parse(
        await client.listTools(cursor === undefined ? {} : { cursor }, options)
      );

      const listed = tools.map(({ name, description, inputSchema }) => ({
        name,
        description: description ?? "",
        inputSchema,
      }));

      return nextCursor === undefined || page + 1 >= MAX_LISTED_PAGES
        ? listed
        : [...listed, ...(await listFrom(nextCursor, page + 1))];
    };

    return await listFrom(undefined, 0);
  });

export const callMcpTool = async (
  http: ToolHttpClient,
  connection: McpConnection,
  toolName: string,
  input: ToolInputValues,
  signal: AbortSignal
): Promise<HttpToolResponse> => {
  const called = await withClient(
    http,
    connection,
    signal,
    async (client, options) =>
      callToolResultSchema.parse(
        await client.callTool({ name: toolName, arguments: input }, options)
      )
  );

  if (called.isErr()) {
    return { outcome: "failed", httpStatus: null, result: called.error };
  }

  const text = called.value.content
    .flatMap(({ type, text: blockText }) =>
      type === "text" && blockText !== undefined ? [blockText] : []
    )
    .join("\n");

  return {
    outcome: called.value.isError === true ? "failed" : "succeeded",
    httpStatus: null,
    result: cutText(text, MAX_RESULT_CHARACTERS),
  };
};
