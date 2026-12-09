import { Link } from "@tanstack/react-router";
import { PlusIcon, ServerIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/shared/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/components/ui/empty";

const AddServerButton = () => (
  <Button render={<Link to="/tools/mcp" />} variant="outline">
    <PlusIcon data-icon="inline-start" />
    Add MCP server
  </Button>
);

const NoServers = () => (
  <Empty className="border">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <ServerIcon />
      </EmptyMedia>
      <EmptyTitle>No MCP servers</EmptyTitle>
      <EmptyDescription>
        If your systems already run an MCP server, add it here. Tuntas loads its
        tools, and you set what the AI may do with each one.
      </EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <AddServerButton />
    </EmptyContent>
  </Empty>
);

export const McpServersSection = ({
  hasServers,
  children,
}: {
  hasServers: boolean;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-heading">MCP servers</h2>
        <p className="text-muted-foreground max-w-2xl">
          Tools from your own MCP server. A tool isn't offered to the AI until
          you set its risk level.
        </p>
      </div>
      {hasServers ? <AddServerButton /> : null}
    </div>
    {hasServers ? children : <NoServers />}
  </section>
);
