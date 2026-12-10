import type { McpServer, McpTool } from "@tuntas/contracts";
import { RefreshCwIcon, ServerIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { DataTable } from "@/shared/components/data-table";
import type { DataTableColumnDef } from "@/shared/components/data-table";
import { RelativeTime } from "@/shared/components/relative-time";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/components/ui/alert-dialog";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Spinner } from "@/shared/components/ui/spinner";

import { mcpAiUseOf } from "../utils/mcp-tools";
import { McpToolIdentitySwitch, McpToolRiskSelect } from "./mcp-tool-rules";
import type { McpToolRules } from "./mcp-tool-rules";

const RemoveServerButton = ({
  serverName,
  isRemoving,
  onRemove,
}: {
  serverName: string;
  isRemoving: boolean;
  onRemove: () => void;
}) => {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger
        render={
          <Button
            aria-label={`Remove ${serverName}`}
            disabled={isRemoving}
            size="icon"
            variant="ghost"
          />
        }
      >
        {isRemoving ? <Spinner /> : <Trash2Icon />}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-danger-soft text-danger">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Remove {serverName}?</AlertDialogTitle>
          <AlertDialogDescription>
            The AI stops calling its tools from the next Agent run, and its
            secret headers are deleted. Past calls stay in the record.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep server</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
            variant="destructive"
          >
            Remove server
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const columnsFor = (
  savingToolId: string | null,
  onConfigure: (tool: McpTool, rules: McpToolRules) => void
): DataTableColumnDef<McpTool>[] => [
  {
    accessorKey: "name",
    header: "Tool",
    meta: { cardRole: "title" },
    cell: ({ row }) => (
      <div className="flex max-w-md min-w-56 flex-col gap-1 whitespace-normal">
        <span className="font-mono font-medium">{row.original.name}</span>
        <span className="text-muted-foreground line-clamp-2">
          {row.original.description === ""
            ? "No description"
            : row.original.description}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "riskLevel",
    header: "Risk level",
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <McpToolRiskSelect
          disabled={savingToolId === row.original.toolId}
          onChange={(rules) => {
            onConfigure(row.original, rules);
          }}
          tool={row.original}
        />
        {savingToolId === row.original.toolId ? <Spinner /> : null}
      </div>
    ),
  },
  {
    accessorKey: "requiresVerifiedIdentity",
    header: "Verified identity",
    enableSorting: false,
    cell: ({ row }) => (
      <McpToolIdentitySwitch
        disabled={savingToolId === row.original.toolId}
        onChange={(rules) => {
          onConfigure(row.original, rules);
        }}
        tool={row.original}
      />
    ),
  },
  {
    accessorKey: "offeredTo",
    header: "AI",
    enableSorting: false,
    cell: ({ row }) => {
      const use = mcpAiUseOf(row.original);

      return (
        <div className="flex max-w-56 flex-col gap-1 whitespace-normal">
          <Badge variant={use.variant}>{use.title}</Badge>
          {use.note === null ? null : (
            <span className="text-muted-foreground text-xs">{use.note}</span>
          )}
        </div>
      );
    },
  },
];

export const McpServerCard = ({
  server,
  isRefreshing,
  isRemoving,
  savingToolId,
  onRefresh,
  onRemove,
  onConfigure,
}: {
  server: McpServer;
  isRefreshing: boolean;
  isRemoving: boolean;
  savingToolId: string | null;
  onRefresh: () => void;
  onRemove: () => void;
  onConfigure: (tool: McpTool, rules: McpToolRules) => void;
}) => (
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <ServerIcon className="size-4" />
        {server.name}
      </CardTitle>
      <CardDescription className="flex flex-col gap-2">
        <span className="font-mono text-xs break-all">{server.url}</span>
        <span className="flex flex-wrap items-center gap-1">
          {server.credentialHeaderNames.length === 0 ? (
            <Badge variant="muted">No secret header</Badge>
          ) : (
            server.credentialHeaderNames.map((name) => (
              <Badge className="font-mono" key={name} variant="muted">
                {name}
              </Badge>
            ))
          )}
          {server.syncedAt === null ? null : (
            <span className="text-muted-foreground text-xs">
              · Tools loaded <RelativeTime value={server.syncedAt} />
            </span>
          )}
        </span>
      </CardDescription>
      <CardAction className="flex gap-1">
        <Button
          disabled={isRefreshing}
          onClick={onRefresh}
          size="sm"
          variant="outline"
        >
          {isRefreshing ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <RefreshCwIcon data-icon="inline-start" />
          )}
          Refresh
        </Button>
        <RemoveServerButton
          isRemoving={isRemoving}
          onRemove={onRemove}
          serverName={server.name}
        />
      </CardAction>
    </CardHeader>
    <CardContent>
      <DataTable
        columns={columnsFor(savingToolId, onConfigure)}
        data={server.tools}
        narrowLayout="cards"
        empty="The server lists no tools. Add them on your MCP server, then press Refresh."
        pageSize={50}
      />
    </CardContent>
  </Card>
);
