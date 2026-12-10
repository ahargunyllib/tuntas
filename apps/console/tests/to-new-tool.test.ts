import { toolIdSchema } from "@tuntas/contracts";
import type { Tool } from "@tuntas/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  emptyInputField,
  emptyToolForm,
  toNewTool,
  toToolEdit,
  toToolFormValues,
} from "../src/features/tools/utils/to-new-tool.ts";

describe(toNewTool, () => {
  it("turns the form into the tool the server registers", () => {
    expect(
      toNewTool({
        ...emptyToolForm(),
        name: " refund_order ",
        description: " Refunds a paid order. ",
        endpoint: " https://api.example.com/refund ",
        riskLevel: "needs_approval",
        requiresVerifiedIdentity: true,
        inputFields: [
          {
            ...emptyInputField(),
            name: "orderNumber",
            description: " Like KN-20431 ",
          },
          {
            ...emptyInputField(),
            name: "reason",
            allowedValues: "damaged, wrong_item, ,late",
          },
          {
            ...emptyInputField(),
            name: "notifyCustomer",
            type: "boolean",
            required: false,
            allowedValues: "ignored",
          },
        ],
        secretHeaders: [
          { key: "a", name: " Authorization ", value: " Bearer x " },
        ],
      })
    ).toStrictEqual({
      name: "refund_order",
      description: "Refunds a paid order.",
      endpoint: "https://api.example.com/refund",
      riskLevel: "needs_approval",
      requiresVerifiedIdentity: true,
      inputSchema: {
        type: "object",
        properties: {
          orderNumber: { type: "string", description: "Like KN-20431" },
          reason: { type: "string", enum: ["damaged", "wrong_item", "late"] },
          notifyCustomer: { type: "boolean" },
        },
        required: ["orderNumber", "reason"],
      },
      secretHeaders: [{ name: "Authorization", value: " Bearer x " }],
    });
  });
});

const REFUND_TOOL: Tool = {
  toolId: toolIdSchema.parse("tool_refund"),
  name: "refund_order",
  description: "Refunds a paid order.",
  endpoint: "https://api.example.com/refund",
  riskLevel: "needs_approval",
  requiresVerifiedIdentity: true,
  inputSchema: {
    type: "object",
    properties: {
      orderNumber: { type: "string", description: "Like KN-20431" },
      reason: { type: "string", enum: ["damaged", "wrong_item", "late"] },
      notifyCustomer: { type: "boolean" },
    },
    required: ["orderNumber", "reason"],
  },
  credentialHeaderNames: ["Authorization"],
  offeredTo: "verified_customers",
  createdAt: "2026-12-10T00:00:00.000Z",
};

describe(toToolEdit, () => {
  it("keeps the stored secret headers when the form leaves them alone", () => {
    expect(
      toToolEdit(REFUND_TOOL.toolId, toToolFormValues(REFUND_TOOL))
    ).toStrictEqual({
      toolId: REFUND_TOOL.toolId,
      name: REFUND_TOOL.name,
      description: REFUND_TOOL.description,
      endpoint: REFUND_TOOL.endpoint,
      riskLevel: REFUND_TOOL.riskLevel,
      requiresVerifiedIdentity: true,
      inputSchema: REFUND_TOOL.inputSchema,
      secretHeaders: { action: "keep" },
    });
  });

  it("replaces the secret headers with the ones entered", () => {
    expect(
      toToolEdit(REFUND_TOOL.toolId, {
        ...toToolFormValues(REFUND_TOOL),
        keepSecretHeaders: false,
        secretHeaders: [{ key: "a", name: " X-Api-Key ", value: "k" }],
      }).secretHeaders
    ).toStrictEqual({
      action: "replace",
      secretHeaders: [{ name: "X-Api-Key", value: "k" }],
    });
  });
});
