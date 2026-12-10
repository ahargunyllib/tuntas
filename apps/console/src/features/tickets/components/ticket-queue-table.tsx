import type { QueuedTicket } from "@tuntas/contracts";

import { DataTable } from "@/shared/components/data-table";
import type { DataTableColumnDef } from "@/shared/components/data-table";
import { TicketLink } from "@/shared/components/ticket-link";

import { queueWaiting } from "../utils/queue-waiting";
import { EscalationWhy } from "./escalation-why";
import { QueueWaitingTime } from "./queue-waiting-time";
import { TicketStatusBadge } from "./ticket-status-badge";
import { UrgencyLabel } from "./urgency-label";

type QueueRow = QueuedTicket & { waiting: ReturnType<typeof queueWaiting> };

const columns: DataTableColumnDef<QueueRow>[] = [
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <div className="flex flex-col items-start gap-1">
        <TicketStatusBadge
          ownerName={row.original.ownerName}
          status={row.original.status}
        />
        <span className="text-small hidden data-table-narrow:block">
          <QueueWaitingTime
            queuedAt={row.original.queuedAt}
            waiting={row.original.waiting}
          />
        </span>
      </div>
    ),
  },
  {
    accessorKey: "ticketNumber",
    header: "Ticket",
    cell: ({ row }) => (
      <div className="flex flex-col">
        <TicketLink ticketNumber={row.original.ticketNumber} />
        <span className="text-small text-muted-foreground hidden whitespace-normal data-table-narrow:block">
          {row.original.customerName}
        </span>
      </div>
    ),
  },
  {
    id: "why",
    header: "Why",
    meta: { priority: "low" },
    cell: ({ row }) => (
      <EscalationWhy
        approvalPending={row.original.approvalPending}
        escalationCategory={row.original.escalationCategory}
      />
    ),
  },
  {
    accessorKey: "customerName",
    header: "Customer",
    meta: { priority: "low" },
  },
  {
    accessorKey: "urgency",
    header: "Urgency",
    cell: ({ row }) => <UrgencyLabel urgency={row.original.urgency} />,
  },
  {
    accessorKey: "queuedAt",
    header: "Waiting",
    meta: { priority: "low" },
    cell: ({ row }) => (
      <QueueWaitingTime
        queuedAt={row.original.queuedAt}
        waiting={row.original.waiting}
      />
    ),
  },
];

export const TicketQueueTable = ({
  tickets,
  unclaimedMinutes,
  now,
}: {
  tickets: QueuedTicket[];
  unclaimedMinutes: number;
  now: number;
}) => (
  <DataTable
    columns={columns}
    data={tickets.map((ticket) => ({
      ...ticket,
      waiting: queueWaiting(ticket, unclaimedMinutes, now),
    }))}
    empty="The queue is empty. No ticket needs a person right now."
    pageSize={50}
  />
);
