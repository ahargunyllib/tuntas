import { createFileRoute, Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";

import { IdentityEndpointContainer } from "@/features/tools/containers/identity-endpoint-container";
import { McpServersContainer } from "@/features/tools/containers/mcp-servers-container";
import { ToolsContainer } from "@/features/tools/containers/tools-container";
import { Button } from "@/shared/components/ui/button";

const ToolsPage = () => (
  <>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-title">Tools</h1>
        <p className="text-muted-foreground max-w-2xl">
          Endpoints in your own systems that the AI can call, such as looking up
          an order. Each tool's risk level decides whether the AI may call it on
          its own.
        </p>
      </div>
      <Button render={<Link to="/tools/new" />}>
        <PlusIcon data-icon="inline-start" />
        Register tool
      </Button>
    </div>
    <ToolsContainer />
    <McpServersContainer />
    <IdentityEndpointContainer />
  </>
);

export const Route = createFileRoute("/_console/tools/")({
  component: ToolsPage,
});
