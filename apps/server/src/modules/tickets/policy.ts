import type { TICKET_STATUSES } from "@tuntas/db";

type TicketStatus = (typeof TICKET_STATUSES)[number];

export type CustomerMessageRoute =
  | { action: "keep_out_of_locked_ticket" }
  | { action: "post_to_ticket"; reopenAs: TicketStatus | null };

const REOPENED_BY_A_CUSTOMER_REPLY: ReadonlySet<TicketStatus> = new Set([
  "waiting_on_customer",
  "resolved",
]);

export const routeCustomerMessage = (
  status: TicketStatus,
  hasOwner: boolean
): CustomerMessageRoute => {
  if (status === "closed") {
    return { action: "keep_out_of_locked_ticket" };
  }

  if (!REOPENED_BY_A_CUSTOMER_REPLY.has(status)) {
    return { action: "post_to_ticket", reopenAs: null };
  }

  return {
    action: "post_to_ticket",
    reopenAs: hasOwner ? "in_progress" : "open",
  };
};
