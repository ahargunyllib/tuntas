import { createId } from "@tuntas/db";
import { describe, expect, it } from "vite-plus/test";

import {
  checkEndpoint,
  idempotencyKey,
  offeredTo,
  isPublicAddress,
  toolInputValidator,
} from "../src/modules/tools/policy.ts";

const RUN = createId("agentRun");
const OTHER_RUN = createId("agentRun");
const TOOL = { id: createId("tool") };

const ORDER_INPUT = toolInputValidator({
  type: "object",
  properties: {
    orderNumber: { type: "string" },
    quantity: { type: "integer" },
    channel: { type: "string", enum: ["email", "whatsapp"] },
  },
  required: ["orderNumber"],
});

describe("tool policy", () => {
  it.each(["8.8.8.8", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "treats %s as public",
    (address) => {
      expect(isPublicAddress(address)).toBeTruthy();
    }
  );

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.20.0.5",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "not-an-address",
  ])("treats %s as not public", (address) => {
    expect(isPublicAddress(address)).toBeFalsy();
  });

  it("allows a public https endpoint", () => {
    expect(
      checkEndpoint("https://api.example.com/orders", false).isOk()
    ).toBeTruthy();
  });

  it.each([
    "http://api.example.com/orders",
    "https://localhost/orders",
    "https://app.localhost/orders",
    "https://127.0.0.1/orders",
    "https://169.254.169.254/latest",
    "https://[::1]/orders",
    "https://[::ffff:10.0.0.1]/orders",
  ])("refuses %s", (endpoint) => {
    expect(checkEndpoint(endpoint, false).isErr()).toBeTruthy();
  });

  it("allows any endpoint when private endpoints are allowed", () => {
    expect(checkEndpoint("http://127.0.0.1:8080/x", true).isOk()).toBeTruthy();
  });

  it.each([
    ["read", false, "every_customer"],
    ["safe_write", false, "every_customer"],
    ["read", true, "verified_customers"],
    ["safe_write", true, "verified_customers"],
    ["needs_approval", false, "every_customer"],
    ["needs_approval", true, "verified_customers"],
  ] as const)(
    "offers a %s tool that needs a verified identity (%s) to %s",
    (riskLevel, requiresVerifiedIdentity, customers) => {
      expect(offeredTo({ riskLevel, requiresVerifiedIdentity })).toBe(
        customers
      );
    }
  );

  it("derives the same idempotency key for the same run, tool, and input in any key order", () => {
    const key = idempotencyKey(RUN, TOOL, { a: 1, b: "x" });

    expect(key).toMatch(/^[0-9a-f]{64}$/u);
    expect(idempotencyKey(RUN, TOOL, { b: "x", a: 1 })).toBe(key);
    expect(idempotencyKey(OTHER_RUN, TOOL, { a: 1, b: "x" })).not.toBe(key);
    expect(idempotencyKey(RUN, TOOL, { a: 2, b: "x" })).not.toBe(key);
  });

  it.each([
    { orderNumber: "RR-1" },
    { orderNumber: "RR-1", quantity: 2, channel: "email" },
  ])("accepts tool input %j", (input) => {
    expect(ORDER_INPUT.safeParse(input).success).toBeTruthy();
  });

  it.each([
    {},
    { orderNumber: "RR-1", quantity: 1.5 },
    { orderNumber: "RR-1", channel: "sms" },
    { orderNumber: "RR-1", extra: true },
  ])("refuses tool input %j", (input) => {
    expect(ORDER_INPUT.safeParse(input).success).toBeFalsy();
  });
});
