import type { Tool } from "@tuntas/contracts";

type RiskLevel = Tool["riskLevel"];

export const riskLevels: {
  value: RiskLevel;
  title: string;
  description: string;
}[] = [
  {
    value: "read",
    title: "Read",
    description:
      "Looks up data, such as an order's status. The AI calls it on its own.",
  },
  {
    value: "safe_write",
    title: "Safe write",
    description:
      "A low-risk, reversible change on the Customer's own data, such as resending an invoice. The AI calls it on its own, with an Idempotency-Key header so a repeat does nothing.",
  },
  {
    value: "needs_approval",
    title: "Needs approval",
    description:
      "A refund, a cancellation, or anything hard to undo. The AI won't call it until Approvals arrive.",
  },
];

export const riskLevelTitle = (riskLevel: RiskLevel) =>
  riskLevels.find((level) => level.value === riskLevel)?.title ?? riskLevel;

export const notOfferedReason = (
  tool: Pick<Tool, "riskLevel" | "requiresVerifiedIdentity">
) =>
  tool.riskLevel === "needs_approval"
    ? "It needs an Operator's approval, which isn't available yet."
    : "It needs a verified Customer identity, which isn't available yet.";
