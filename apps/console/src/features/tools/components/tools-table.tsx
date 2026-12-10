import type { Tool } from "@tuntas/contracts";

import { DataTable } from "@/shared/components/data-table";
import type { DataTableColumnDef } from "@/shared/components/data-table";
import { Badge } from "@/shared/components/ui/badge";

import { aiUseOf, riskLevelTitle } from "../utils/risk-levels";
import { DeleteToolButton } from "./delete-tool-button";

const riskBadgeVariant = {
  read: "muted",
  safe_write: "active",
  needs_approval: "attention",
} as const;

const columnsFor = (
  deletingToolId: string | null,
  onDelete: (tool: Tool) => void
): DataTableColumnDef<Tool>[] => [
  {
    accessorKey: "name",
    header: "Tool",
    meta: { cardRole: "title" },
    cell: ({ row }) => (
      <div className="flex max-w-md min-w-56 flex-col gap-1 whitespace-normal">
        <span className="font-mono font-medium">{row.original.name}</span>
        <span className="text-muted-foreground line-clamp-2">
          {row.original.description}
        </span>
        <span className="text-muted-foreground font-mono text-xs break-all">
          {row.original.endpoint}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "riskLevel",
    header: "Risk level",
    cell: ({ row }) => (
      <Badge variant={riskBadgeVariant[row.original.riskLevel]}>
        {riskLevelTitle(row.original.riskLevel)}
      </Badge>
    ),
  },
  {
    accessorKey: "offeredTo",
    header: "AI",
    cell: ({ row }) => {
      const label = aiUseOf(row.original);

      return (
        <div className="flex max-w-56 flex-col gap-1 whitespace-normal">
          <Badge variant={label.variant}>{label.title}</Badge>
          {label.note === null ? null : (
            <span className="text-muted-foreground text-xs">{label.note}</span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "credentialHeaderNames",
    header: "Secret headers",
    enableSorting: false,
    cell: ({ row }) =>
      row.original.credentialHeaderNames.length === 0 ? (
        <span className="text-muted-foreground">None</span>
      ) : (
        <span className="font-mono text-xs">
          {row.original.credentialHeaderNames.join(", ")}
        </span>
      ),
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { cardRole: "action" },
    enableSorting: false,
    cell: ({ row }) => (
      <DeleteToolButton
        isDeleting={deletingToolId === row.original.toolId}
        onDelete={() => {
          onDelete(row.original);
        }}
        toolName={row.original.name}
      />
    ),
  },
];

export const ToolsTable = ({
  tools,
  deletingToolId,
  onDelete,
}: {
  tools: Tool[];
  deletingToolId: string | null;
  onDelete: (tool: Tool) => void;
}) => (
  <DataTable
    columns={columnsFor(deletingToolId, onDelete)}
    data={tools}
    narrowLayout="cards"
    empty="No tools yet. Register one so the AI can look up live data, like an order's status."
    pageSize={50}
  />
);
