import { BookOpenIcon, EllipsisIcon, UploadIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";

import { DataTable, DataTableSortHeader } from "@/shared/components/data-table";
import type { DataTableColumnDef } from "@/shared/components/data-table";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
} from "@/shared/components/ui/avatar";
import { Badge } from "@/shared/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/shared/components/ui/breadcrumb";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/shared/components/ui/chart";
import type { ChartConfig } from "@/shared/components/ui/chart";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/components/ui/empty";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/shared/components/ui/tabs";

import { ShowcaseSection } from "./showcase-section";

interface KnowledgeDocument {
  name: string;
  status: "ready" | "conflict" | "outdated" | "failed";
  answers: number;
  updatedAt: string;
}

const documents: KnowledgeDocument[] = [
  {
    name: "Return policy.pdf",
    status: "conflict",
    answers: 12,
    updatedAt: "2026-12-03",
  },
  { name: "FAQ.md", status: "conflict", answers: 31, updatedAt: "2026-11-28" },
  {
    name: "Shipping rates.xlsx",
    status: "outdated",
    answers: 7,
    updatedAt: "2026-04-02",
  },
  {
    name: "Product catalog.pdf",
    status: "ready",
    answers: 54,
    updatedAt: "2026-12-01",
  },
  {
    name: "Warranty terms.pdf",
    status: "ready",
    answers: 9,
    updatedAt: "2026-10-15",
  },
  {
    name: "pricing.pdf",
    status: "failed",
    answers: 0,
    updatedAt: "2026-12-07",
  },
];

const statusBadge = {
  ready: { label: "Ready", variant: "resolved" },
  conflict: { label: "Conflict", variant: "attention" },
  outdated: { label: "Outdated", variant: "attention" },
  failed: { label: "Failed", variant: "destructive" },
} as const;

const columns: DataTableColumnDef<KnowledgeDocument>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => (
      <DataTableSortHeader column={column} title="Document" />
    ),
    cell: ({ row }) => (
      <span className="font-semibold">{row.original.name}</span>
    ),
    filterFn: "includesString",
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const badge = statusBadge[row.original.status];

      return <Badge variant={badge.variant}>{badge.label}</Badge>;
    },
  },
  {
    accessorKey: "answers",
    header: ({ column }) => (
      <DataTableSortHeader column={column} title="Cited in" />
    ),
    cell: ({ row }) => `${row.original.answers} answers`,
  },
  {
    accessorKey: "updatedAt",
    header: ({ column }) => (
      <DataTableSortHeader column={column} title="Updated" />
    ),
    cell: ({ row }) => (
      <span className="text-mono text-muted-foreground font-mono">
        {row.original.updatedAt}
      </span>
    ),
  },
  {
    id: "actions",
    cell: ({ row }) => (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={`Actions for ${row.original.name}`}
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem>View sources</DropdownMenuItem>
          <DropdownMenuItem>Upload new version</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            Delete document
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
];

const resolutionData = [
  { day: "Mon", ai: 42, operator: 11 },
  { day: "Tue", ai: 51, operator: 9 },
  { day: "Wed", ai: 38, operator: 14 },
  { day: "Thu", ai: 57, operator: 8 },
  { day: "Fri", ai: 63, operator: 12 },
  { day: "Sat", ai: 29, operator: 4 },
  { day: "Sun", ai: 22, operator: 3 },
];

const chartConfig = {
  ai: { label: "Resolved by AI", color: "var(--chart-1)" },
  operator: { label: "Resolved by an operator", color: "var(--chart-2)" },
} satisfies ChartConfig;

const KnowledgeTable = () => (
  <DataTable
    columns={columns}
    data={documents}
    empty="No documents match."
    pageSize={5}
    toolbar={(setFilter, getFilter) => (
      <Input
        className="max-w-xs"
        onChange={(event) => {
          setFilter("name", event.target.value);
        }}
        placeholder="Filter documents"
        value={getFilter("name")}
      />
    )}
  />
);

export const DataShowcase = () => (
  <>
    <ShowcaseSection title="Navigation">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="#">Knowledge</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Return policy.pdf</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Tabs className="max-w-xl" defaultValue="documents">
        <TabsList>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="answers">Saved answers</TabsTrigger>
          <TabsTrigger value="websites">Websites</TabsTrigger>
        </TabsList>
        <TabsContent className="text-muted-foreground pt-2" value="documents">
          Files the AI reads to answer customers.
        </TabsContent>
        <TabsContent className="text-muted-foreground pt-2" value="answers">
          Questions with an exact answer you wrote.
        </TabsContent>
        <TabsContent className="text-muted-foreground pt-2" value="websites">
          Public pages read during onboarding.
        </TabsContent>
      </Tabs>
    </ShowcaseSection>

    <ShowcaseSection
      description="Sortable, filterable, paginated. Built on TanStack Table."
      title="Data table"
    >
      <KnowledgeTable />
    </ShowcaseSection>

    <ShowcaseSection
      description="The brand has no chart palette yet, so charts use green and neutrals."
      title="Chart"
    >
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Resolutions this week</CardTitle>
          <CardDescription>
            Tickets resolved, by who resolved them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer className="h-56 w-full" config={chartConfig}>
            <BarChart accessibilityLayer data={resolutionData}>
              <CartesianGrid vertical={false} />
              <XAxis
                axisLine={false}
                dataKey="day"
                tickLine={false}
                tickMargin={8}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar
                dataKey="ai"
                fill="var(--color-ai)"
                radius={[0, 0, 4, 4]}
                stackId="a"
              />
              <Bar
                dataKey="operator"
                fill="var(--color-operator)"
                radius={[4, 4, 0, 0]}
                stackId="a"
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </ShowcaseSection>

    <ShowcaseSection title="Empty, loading, and people">
      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpenIcon />
            </EmptyMedia>
            <EmptyTitle>No documents yet</EmptyTitle>
            <EmptyDescription>
              Upload your policies and FAQs. The AI answers only from what you
              add here.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button>
              <UploadIcon data-icon="inline-start" />
              Upload document
            </Button>
          </EmptyContent>
        </Empty>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
          <div className="flex items-center gap-3">
            <AvatarGroup>
              <Avatar>
                <AvatarFallback>RI</AvatarFallback>
              </Avatar>
              <Avatar>
                <AvatarFallback>DI</AvatarFallback>
              </Avatar>
              <Avatar>
                <AvatarFallback>AN</AvatarFallback>
              </Avatar>
            </AvatarGroup>
            <span className="text-small text-muted-foreground">
              3 operators online
            </span>
          </div>
        </div>
      </div>
    </ShowcaseSection>
  </>
);
