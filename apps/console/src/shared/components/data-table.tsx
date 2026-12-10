import {
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  columnFilteringFeature,
  columnVisibilityFeature,
  filterFn_includesString,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type {
  Column,
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
  RowData,
  SortingState,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { z } from "zod";

import { Button } from "@/shared/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { cn } from "@/shared/lib/utils";

const filterText = z.string();

const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
});

type DataTableFeatures = typeof dataTableFeatures;

type DataTableColumnDef<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData
>;

interface DataTableProps<TData extends RowData> {
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  empty?: ReactNode;
  toolbar?: (
    setFilter: (columnId: string, value: string) => void,
    getFilter: (columnId: string) => string
  ) => ReactNode;
  pageSize?: number;
  paginate?: boolean;
}

const DataTable = <TData extends RowData>({
  columns,
  data,
  empty = "No results.",
  toolbar,
  pageSize = 10,
  paginate = true,
}: DataTableProps<TData>) => {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);

  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize,
  });

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    state: { sorting, columnFilters, pagination },
  });

  const { rows } = paginate
    ? table.getRowModel()
    : table.getPrePaginatedRowModel();

  const showPagination = paginate && table.getPageCount() > 1;

  return (
    <div className="flex flex-col gap-3">
      {toolbar?.(
        (columnId, value) => table.getColumn(columnId)?.setFilterValue(value),
        (columnId) => {
          const text = filterText.safeParse(
            table.getColumn(columnId)?.getFilterValue()
          );

          return text.success ? text.data : "";
        }
      )}
      <div className="bg-card overflow-hidden rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  className="text-muted-foreground h-24 text-center"
                  colSpan={columns.length}
                >
                  {empty}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {showPagination ? (
        <div className="flex items-center justify-end gap-2">
          <span className="text-small text-muted-foreground mr-auto">
            Page {pagination.pageIndex + 1} of {table.getPageCount()}
          </span>
          <Button
            disabled={!table.getCanPreviousPage()}
            onClick={() => {
              table.previousPage();
            }}
            size="sm"
            variant="outline"
          >
            Previous
          </Button>
          <Button
            disabled={!table.getCanNextPage()}
            onClick={() => {
              table.nextPage();
            }}
            size="sm"
            variant="outline"
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
};

const DataTableSortHeader = <TData extends RowData>({
  column,
  title,
  className,
}: {
  column: Column<DataTableFeatures, TData>;
  title: string;
  className?: string;
}) => {
  const sorted = column.getIsSorted();
  let SortIcon = ArrowUpDownIcon;

  if (sorted === "asc") {
    SortIcon = ArrowUpIcon;
  } else if (sorted === "desc") {
    SortIcon = ArrowDownIcon;
  }

  return (
    <Button
      className={cn("-ml-2", className)}
      onClick={() => {
        column.toggleSorting(sorted === "asc");
      }}
      size="sm"
      variant="ghost"
    >
      {title}
      <SortIcon data-icon="inline-end" />
    </Button>
  );
};

export { DataTable, DataTableSortHeader };

export type { DataTableColumnDef };
