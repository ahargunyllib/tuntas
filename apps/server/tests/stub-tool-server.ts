import { once } from "node:events";
import { createServer } from "node:http";

import { z } from "zod";

export interface ReceivedToolRequest {
  method: string;
  path: string;
  headers: Headers;
  body: string;
}

export interface StubReply {
  status: number;
  body: string;
}

export const startStubToolServer = async (reply: StubReply) => {
  const received: ReceivedToolRequest[] = [];

  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];

    request.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });

    request.on("end", () => {
      received.push({
        method: request.method ?? "",
        path: request.url ?? "",
        headers: new Headers(
          Object.entries(request.headers).flatMap(([name, value]) =>
            value === undefined ? [] : [[name, String(value)]]
          )
        ),
        body: Buffer.concat(chunks).toString("utf-8"),
      });

      response.writeHead(reply.status, { "content-type": "application/json" });
      response.end(reply.body);
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const { port } = z.object({ port: z.number() }).parse(server.address());

  return {
    url: (path: string) => `http://127.0.0.1:${port}${path}`,
    received,
    [Symbol.asyncDispose]: async () => {
      server.close();
      await once(server, "close");
    },
  };
};
