import { Link } from "@tanstack/react-router";
import type { KnowledgeDocumentSummary } from "@tuntas/contracts";

import { DataTable } from "@/shared/components/data-table";
import type { DataTableColumnDef } from "@/shared/components/data-table";
import { RelativeTime } from "@/shared/components/relative-time";
import { Badge } from "@/shared/components/ui/badge";

import { formatCharacters } from "../utils/knowledge-errors";
import { KNOWLEDGE_ORIGIN_TITLES } from "../utils/knowledge-origins";
import { KnowledgeWarningBadge } from "./knowledge-warning-badge";
import { RemoveKnowledgeButton } from "./remove-knowledge-button";

const columnsFor = (
  removingId: string | null,
  onRemove: (document: KnowledgeDocumentSummary) => void,
  warningCounts: ReadonlyMap<string, number>
): DataTableColumnDef<KnowledgeDocumentSummary>[] => [
  {
    accessorKey: "title",
    header: "Document",
    cell: ({ row }) => (
      <div className="flex max-w-md min-w-56 flex-col gap-1 whitespace-normal">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            className="touch-target relative font-medium underline-offset-4 hover:underline"
            params={{ id: row.original.knowledgeDocumentId }}
            to="/knowledge/$id"
          >
            {row.original.title}
          </Link>
          <KnowledgeWarningBadge
            count={warningCounts.get(row.original.knowledgeDocumentId) ?? 0}
          />
        </div>
        <span className="text-muted-foreground line-clamp-2">
          {row.original.sections.length === 0
            ? "No sections"
            : row.original.sections.join(" · ")}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "origin",
    header: "Source",
    meta: { priority: "low" },
    cell: ({ row }) => (
      <Badge variant="muted">
        {KNOWLEDGE_ORIGIN_TITLES[row.original.origin]}
      </Badge>
    ),
  },
  {
    accessorKey: "characters",
    header: "Characters",
    meta: { priority: "low" },
    cell: ({ row }) => (
      <span className="tabular-nums">
        {formatCharacters(row.original.characters)}
      </span>
    ),
  },
  {
    accessorKey: "updatedAt",
    header: "Updated",
    meta: { priority: "low" },
    cell: ({ row }) => <RelativeTime value={row.original.updatedAt} />,
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <RemoveKnowledgeButton
        kind="document"
        isRemoving={removingId === row.original.knowledgeDocumentId}
        onRemove={() => {
          onRemove(row.original);
        }}
        title={row.original.title}
      />
    ),
  },
];

export const KnowledgeDocumentsTable = ({
  documents,
  removingId,
  onRemove,
  warningCounts,
}: {
  documents: KnowledgeDocumentSummary[];
  removingId: string | null;
  onRemove: (document: KnowledgeDocumentSummary) => void;
  warningCounts: ReadonlyMap<string, number>;
}) => (
  <DataTable
    columns={columnsFor(removingId, onRemove, warningCounts)}
    data={documents}
    empty="No knowledge yet. Add a document so the AI can answer questions about your policies."
    pageSize={50}
  />
);
