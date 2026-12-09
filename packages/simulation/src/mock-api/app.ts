import { Hono } from "hono";

import type { MockApi, MockResponse, MockTool } from "./tool.ts";
import { respondWith } from "./tool.ts";

export const LOCAL_MOCK_API_PORT = 4010;

export const LOCAL_MOCK_API_URL = `http://127.0.0.1:${LOCAL_MOCK_API_PORT}`;

const BEARER_PREFIX = "Bearer ";

interface MockBusiness {
  token: string;
  tools: Map<string, MockTool>;
  repliesByIdempotencyKey: Map<string, MockResponse>;
}

const respond = ({ status, body }: MockResponse) =>
  new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });

const handleWrite = (
  business: MockBusiness,
  tool: MockTool,
  idempotencyKey: string | undefined,
  body: string
) => {
  if (idempotencyKey === undefined || idempotencyKey === "") {
    return respondWith(400, {
      error: "A safe write needs an Idempotency-Key header",
    });
  }

  const replyKey = `${tool.name}\n${idempotencyKey}`;
  const earlier = business.repliesByIdempotencyKey.get(replyKey);

  if (earlier !== undefined) {
    return earlier;
  }

  const reply = tool.handle(body);
  business.repliesByIdempotencyKey.set(replyKey, reply);

  return reply;
};

export const createMockApiApp = (apis: MockApi[]) => {
  const businesses = new Map(
    apis.map((api): [string, MockBusiness] => [
      api.slug,
      {
        token: api.token,
        tools: new Map(api.createTools().map((tool) => [tool.name, tool])),
        repliesByIdempotencyKey: new Map(),
      },
    ])
  );

  return new Hono()
    .get("/health", (c) => c.json({ ok: true }))
    .post("/:business/:tool", async (c) => {
      const business = businesses.get(c.req.param("business"));
      const tool = business?.tools.get(c.req.param("tool"));

      if (business === undefined || tool === undefined) {
        return respond(respondWith(404, { error: "No such tool" }));
      }

      if (
        c.req.header("authorization") !== `${BEARER_PREFIX}${business.token}`
      ) {
        return respond(respondWith(401, { error: "Invalid credentials" }));
      }

      const body = await c.req.text();

      if (tool.riskLevel === "safe_write") {
        return respond(
          handleWrite(business, tool, c.req.header("idempotency-key"), body)
        );
      }

      return respond(tool.handle(body));
    });
};
