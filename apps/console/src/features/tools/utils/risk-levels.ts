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
      "A refund, a cancellation, or anything hard to undo. The AI only proposes the call, and the Ticket's Owner approves or rejects it.",
  },
];

export const riskLevelTitle = (riskLevel: RiskLevel) =>
  riskLevels.find((level) => level.value === riskLevel)?.title ?? riskLevel;

interface AiUse {
  title: string;
  note: string | null;
  variant: "resolved" | "active";
  registered: string;
}

const audiences: Record<Tool["offeredTo"], Omit<AiUse, "note">> = {
  every_customer: {
    title: "Every Customer",
    variant: "resolved",
    registered: "The AI can call it from the next Agent run.",
  },
  verified_customers: {
    title: "Verified Customers only",
    variant: "active",
    registered:
      "The AI can call it for Customers who linked their account through your identity endpoint.",
  },
};

const PROPOSES_NOTE =
  "The AI proposes each call; the Ticket's Owner approves it.";

const VERIFIED_NOTE = "After the Customer links their account.";

export const aiUseOf = (tool: Pick<Tool, "riskLevel" | "offeredTo">): AiUse => {
  const audience = audiences[tool.offeredTo];

  if (tool.riskLevel === "needs_approval") {
    return {
      ...audience,
      note: PROPOSES_NOTE,
      registered:
        "The AI can propose it from the next Agent run. The Ticket's Owner approves or rejects each call in Discord.",
    };
  }

  return {
    ...audience,
    note: tool.offeredTo === "verified_customers" ? VERIFIED_NOTE : null,
  };
};
