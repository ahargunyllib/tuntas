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

export const offeredToLabels: Record<
  Tool["offeredTo"],
  {
    title: string;
    note: string | null;
    variant: "resolved" | "active" | "muted";
    registered: string;
  }
> = {
  every_customer: {
    title: "Calls it on its own",
    note: null,
    variant: "resolved",
    registered: "The AI can call it from the next Agent run.",
  },
  verified_customers: {
    title: "Verified Customers only",
    note: "The AI calls it after the Customer links their account.",
    variant: "active",
    registered:
      "The AI can call it for Customers who linked their account through your identity endpoint.",
  },
  no_one: {
    title: "Not offered",
    note: "It needs an Operator's approval, which isn't available yet.",
    variant: "muted",
    registered: "The AI won't call it yet.",
  },
};
