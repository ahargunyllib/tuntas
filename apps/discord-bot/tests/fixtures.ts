import type { OutboxCommand } from "@tuntas/contracts";

type OpenTicket = Extract<OutboxCommand, { kind: "open_ticket" }>;

export const operator = {
  externalId: "448123456789012345",
  displayName: "Ayu",
};

export const openTicket = (
  commandId: string,
  overrides: Partial<OpenTicket> = {}
): OpenTicket => ({
  commandId,
  kind: "open_ticket",
  ticketNumber: "TCK-1042",
  customerName: "Budi",
  urgency: "high",
  summary: {
    customerWants: "A refund for order 7781, which arrived damaged.",
    aiChecked: [
      { finding: "Order 7781 was delivered yesterday", source: "orders" },
    ],
    escalationReason: "Refunds above the limit need a person.",
    suggestedNextSteps: ["Ask for a photo", "Approve the refund"],
    urgencyReason: "The customer can't use what they paid for.",
    toolCalls: [],
  },
  previousTicketNumber: null,
  proposedAction: null,
  ...overrides,
});
