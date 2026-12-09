import { createFileRoute } from "@tanstack/react-router";

import { AddMcpServerContainer } from "@/features/tools/containers/add-mcp-server-container";

const AddMcpServerPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Add MCP server</h1>
      <p className="text-muted-foreground max-w-2xl">
        Tuntas connects to your MCP server over Streamable HTTP and loads its
        tools. You set what the AI may do with each tool afterwards.
      </p>
    </div>
    <AddMcpServerContainer />
  </>
);

export const Route = createFileRoute("/_console/tools/mcp")({
  component: AddMcpServerPage,
});
