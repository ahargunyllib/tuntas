import type { Ticket } from "@tuntas/contracts";

import { Badge } from "@/shared/components/ui/badge";

const statusBadges = {
  open: { label: "Open", variant: "attention" },
  in_progress: { label: "In progress", variant: "active" },
  waiting_on_customer: { label: "Waiting on customer", variant: "muted" },
  resolved: { label: "Resolved", variant: "resolved" },
  closed: { label: "Closed", variant: "muted" },
} as const;

export const TicketStatusBadge = ({
  status,
  ownerName,
}: {
  status: Ticket["status"];
  ownerName: string | null;
}) => {
  const badge = statusBadges[status];

  return (
    <Badge variant={badge.variant}>
      {status === "in_progress" && ownerName !== null
        ? `${badge.label} · ${ownerName}`
        : badge.label}
    </Badge>
  );
};
