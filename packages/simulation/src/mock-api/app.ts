import { randomBytes } from "node:crypto";

import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";

import type { MockApi, MockResponse, MockTool } from "./tool.ts";
import { parseJsonBody, respondWith } from "./tool.ts";

export const LOCAL_MOCK_API_PORT = 4010;

export const LOCAL_MOCK_API_URL = `http://127.0.0.1:${LOCAL_MOCK_API_PORT}`;

export const CUSTOMER_REF_HEADER = "tuntas-customer-ref";

export const LINK_TOKEN_TTL_MS = 10 * 60 * 1000;

const LINK_TOKEN_BYTES = 18;

const BEARER_PREFIX = "Bearer ";

interface LinkToken {
  customerRef: string;
  expiresAt: number;
}

interface MockBusiness {
  api: MockApi;
  tools: Map<string, MockTool>;
  repliesByIdempotencyKey: Map<string, MockResponse>;
  linkTokens: Map<string, LinkToken>;
}

export interface MockApiOptions {
  telegramBotUsername?: string | undefined;
  now?: () => number;
}

const respond = ({ status, body }: MockResponse) =>
  new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });

const handleWrite = (
  business: MockBusiness,
  tool: MockTool,
  request: { idempotencyKey: string | undefined; customerRef: string | null },
  body: string
) => {
  if (request.idempotencyKey === undefined || request.idempotencyKey === "") {
    return respondWith(400, {
      error: "A safe write needs an Idempotency-Key header",
    });
  }

  const replyKey = `${tool.name}\n${request.idempotencyKey}`;
  const earlier = business.repliesByIdempotencyKey.get(replyKey);

  if (earlier !== undefined) {
    return earlier;
  }

  const reply = tool.handle(body, request.customerRef);
  business.repliesByIdempotencyKey.set(replyKey, reply);

  return reply;
};

const issueRequestSchema = z.object({ customer_ref: z.string().min(1) });

const redeemRequestSchema = z.object({ token: z.string().min(1) });

export const createMockApiApp = (
  apis: MockApi[],
  { telegramBotUsername, now = Date.now }: MockApiOptions = {}
) => {
  const businesses = new Map(
    apis.map((api): [string, MockBusiness] => [
      api.slug,
      {
        api,
        tools: new Map(api.createTools().map((tool) => [tool.name, tool])),
        repliesByIdempotencyKey: new Map(),
        linkTokens: new Map(),
      },
    ])
  );

  const authorized = (context: Context) => {
    const business = businesses.get(context.req.param("business") ?? "");

    return business !== undefined &&
      context.req.header("authorization") ===
        `${BEARER_PREFIX}${business.api.token}`
      ? business
      : undefined;
  };

  const issueLinkToken = (business: MockBusiness, customerRef: string) => {
    if (!business.api.customerRefs.includes(customerRef)) {
      return respondWith(404, { error: `No customer ${customerRef}` });
    }

    const token = randomBytes(LINK_TOKEN_BYTES).toString("base64url");
    business.linkTokens.set(token, {
      customerRef,
      expiresAt: now() + LINK_TOKEN_TTL_MS,
    });

    return respondWith(200, {
      token,
      expires_in_seconds: LINK_TOKEN_TTL_MS / 1000,
      deep_link:
        telegramBotUsername === undefined
          ? null
          : `https://t.me/${telegramBotUsername}?start=${token}`,
    });
  };

  const redeemLinkToken = (business: MockBusiness, token: string) => {
    const issued = business.linkTokens.get(token);
    business.linkTokens.delete(token);

    return issued === undefined || issued.expiresAt <= now()
      ? respondWith(404, { error: "The link token is unknown or expired" })
      : respondWith(200, { customerRef: issued.customerRef });
  };

  return new Hono()
    .get("/health", (c) => c.json({ ok: true }))
    .post("/:business/identity/link-tokens", async (c) => {
      const business = authorized(c);

      if (business === undefined) {
        return respond(respondWith(401, { error: "Invalid credentials" }));
      }

      const parsed = parseJsonBody(issueRequestSchema, await c.req.text());

      return respond(
        parsed?.success === true
          ? issueLinkToken(business, parsed.data.customer_ref)
          : respondWith(400, { error: "Send { customer_ref }" })
      );
    })
    .post("/:business/identity/redeem", async (c) => {
      const business = authorized(c);

      if (business === undefined) {
        return respond(respondWith(401, { error: "Invalid credentials" }));
      }

      const parsed = parseJsonBody(redeemRequestSchema, await c.req.text());

      return respond(
        parsed?.success === true
          ? redeemLinkToken(business, parsed.data.token)
          : respondWith(400, { error: "Send { token }" })
      );
    })
    .post("/:business/:tool", async (c) => {
      const business = authorized(c);

      const tool = businesses
        .get(c.req.param("business"))
        ?.tools.get(c.req.param("tool"));

      if (tool === undefined) {
        return respond(respondWith(404, { error: "No such tool" }));
      }

      if (business === undefined) {
        return respond(respondWith(401, { error: "Invalid credentials" }));
      }

      const body = await c.req.text();
      const customerRef = c.req.header(CUSTOMER_REF_HEADER) ?? null;

      if (tool.riskLevel === "safe_write") {
        return respond(
          handleWrite(
            business,
            tool,
            { idempotencyKey: c.req.header("idempotency-key"), customerRef },
            body
          )
        );
      }

      return respond(tool.handle(body, customerRef));
    });
};
