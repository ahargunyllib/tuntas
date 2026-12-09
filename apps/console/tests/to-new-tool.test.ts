import { describe, expect, it } from "vite-plus/test";

import {
  emptyInputField,
  emptyToolForm,
  toNewTool,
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
