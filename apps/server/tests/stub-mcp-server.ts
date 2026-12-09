import { once } from "node:events";

import { serve } from "@hono/node-server";
import {
  McpServer,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import { z } from "zod";

export interface StubMcpTool {
  name: string;
  description: string;
  inputSchema: z.ZodObject;
  reply: { text: string; isError?: boolean };
}

export interface ReceivedMcpCall {
  name: string;
  arguments: unknown;
  headers: Headers;
}

export const startStubMcpServer = async (initialTools: StubMcpTool[]) => {
  const state = { tools: initialTools };
  const calls: ReceivedMcpCall[] = [];
  const requestHeaders: Headers[] = [];

  const serverFor = (headers: Headers) => {
    const server = new McpServer({ name: "stub", version: "0.1.0" });

    for (const tool of state.tools) {
      server.registerTool(
        tool.name,
        { description: tool.description, inputSchema: tool.inputSchema },
        (input) => {
          calls.push({ name: tool.name, arguments: input, headers });

          return {
            content: [{ type: "text", text: tool.reply.text }],
            isError: tool.reply.isError ?? false,
          };
        }
      );
    }

    return server;
  };

  const http = serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      requestHeaders.push(request.headers);

      const server = serverFor(request.headers);

      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });

      await server.connect(transport);

      return await transport.handleRequest(request);
    },
  });

  if (!http.listening) {
    await once(http, "listening");
  }

  const { port } = z.object({ port: z.number() }).parse(http.address());

  return {
    url: `http://127.0.0.1:${port}/mcp`,
    calls,
    requestHeaders,
    replaceTools: (tools: StubMcpTool[]) => {
      state.tools = tools;
    },
    [Symbol.asyncDispose]: async () => {
      http.close();
      await once(http, "close");
    },
  };
};
