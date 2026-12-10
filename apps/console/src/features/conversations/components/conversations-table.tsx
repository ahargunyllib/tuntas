import { Link } from "@tanstack/react-router";
import type { ConversationSummary } from "@tuntas/contracts";
import type { ReactNode } from "react";

import { DataTable, DataTableSortHeader } from "@/shared/components/data-table";
import type { DataTableColumnDef } from "@/shared/components/data-table";
import { RelativeTime } from "@/shared/components/relative-time";
import { TicketLink } from "@/shared/components/ticket-link";
import { Button } from "@/shared/components/ui/button";
import { Spinner } from "@/shared/components/ui/spinner";

import { OutcomeBadge } from "./outcome-badge";

const columns: DataTableColumnDef<ConversationSummary>[] = [
  {
    accessorKey: "customerName",
    header: ({ column }) => (
      <DataTableSortHeader column={column} title="Customer" />
    ),
    cell: ({ row }) => (
      <div className="flex flex-col whitespace-normal">
        <Link
          className="touch-target relative font-semibold underline-offset-4 hover:underline"
          params={{ id: row.original.conversationId }}
          to="/conversations/$id"
        >
          {row.original.customerName}
        </Link>
        <span className="text-small text-muted-foreground hidden data-table-narrow:block">
          <RelativeTime value={row.original.lastMessageAt} />
        </span>
      </div>
    ),
  },
  {
    accessorKey: "outcome",
    header: "Outcome",
    cell: ({ row }) => <OutcomeBadge outcome={row.original.outcome} />,
  },
  {
    accessorKey: "ticketNumber",
    header: "Ticket",
    cell: ({ row }) =>
      row.original.ticketNumber === null ? (
        <span className="text-muted-foreground">None</span>
      ) : (
        <TicketLink ticketNumber={row.original.ticketNumber} />
      ),
  },
  {
    accessorKey: "messageCount",
    meta: { priority: "low" },
    header: ({ column }) => (
      <DataTableSortHeader column={column} title="Messages" />
    ),
  },
  {
    accessorKey: "lastMessageAt",
    header: ({ column }) => (
      <DataTableSortHeader column={column} title="Last message" />
    ),
    meta: { priority: "low" },
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        <RelativeTime value={row.original.lastMessageAt} />
      </span>
    ),
  },
];

export interface LoadMore {
  loading: boolean;
  onLoadMore: () => void;
}

export const ConversationsTable = ({
  conversations,
  empty,
  loadMore,
}: {
  conversations: ConversationSummary[];
  empty: ReactNode;
  loadMore: LoadMore | null;
}) => (
  <div className="flex flex-col gap-4">
    <DataTable
      columns={columns}
      data={conversations}
      empty={empty}
      paginate={false}
    />
    {loadMore === null ? null : (
      <Button
        className="self-start"
        disabled={loadMore.loading}
        onClick={loadMore.onLoadMore}
        variant="outline"
      >
        {loadMore.loading ? <Spinner data-icon="inline-start" /> : null}
        Load older conversations
      </Button>
    )}
  </div>
);
