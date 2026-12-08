import type { QueuedTicket } from "@tuntas/contracts";

import { DataTable } from "@/shared/components/data-table";
import type { DataTableColumnDef } from "@/shared/components/data-table";
import { RelativeTime } from "@/shared/components/relative-time";
import { TicketLink } from "@/shared/components/ticket-link";

import { TicketStatusBadge } from "./ticket-status-badge";
import { UrgencyLabel } from "./urgency-label";

const columns: DataTableColumnDef<QueuedTicket>[] = [
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <TicketStatusBadge
        ownerName={row.original.ownerName}
        status={row.original.status}
      />
    ),
  },
  {
    accessorKey: "ticketNumber",
    header: "Ticket",
    cell: ({ row }) => <TicketLink ticketNumber={row.original.ticketNumber} />,
  },
  { accessorKey: "customerName", header: "Customer" },
  {
    accessorKey: "urgency",
    header: "Urgency",
    cell: ({ row }) => <UrgencyLabel urgency={row.original.urgency} />,
  },
  {
    accessorKey: "openedAt",
    header: "Opened",
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        <RelativeTime value={row.original.openedAt} />
      </span>
    ),
  },
];

export const TicketQueueTable = ({ tickets }: { tickets: QueuedTicket[] }) => (
  <DataTable
    columns={columns}
    data={tickets}
    empty="The queue is empty. No ticket needs a person right now."
    pageSize={50}
  />
);
