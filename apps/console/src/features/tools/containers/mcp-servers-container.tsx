import { isDefinedError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { McpServerCard } from "../components/mcp-server-card";
import { McpServersSection } from "../components/mcp-servers-section";
import { syncSummary } from "../utils/mcp-tools";

export const McpServersContainer = () => {
  const queryClient = useQueryClient();
  const servers = useQuery(orpc.console.mcpServers.list.queryOptions());

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: orpc.console.mcpServers.list.key(),
    });
  };

  const refresh = useMutation(
    orpc.console.mcpServers.refresh.mutationOptions({ onSuccess: invalidate })
  );

  const remove = useMutation(
    orpc.console.mcpServers.remove.mutationOptions({ onSuccess: invalidate })
  );

  const configure = useMutation(
    orpc.console.mcpServers.configureTool.mutationOptions({
      onSuccess: invalidate,
    })
  );

  if (servers.isPending) {
    return <LoadingState label="Loading the MCP servers…" />;
  }

  if (servers.isError) {
    return <LoadError title="We couldn't load the MCP servers" />;
  }

  return (
    <McpServersSection hasServers={servers.data.length > 0}>
      {servers.data.map((server) => (
        <McpServerCard
          isRefreshing={
            refresh.isPending &&
            refresh.variables.mcpServerId === server.mcpServerId
          }
          isRemoving={
            remove.isPending &&
            remove.variables.mcpServerId === server.mcpServerId
          }
          key={server.mcpServerId}
          onConfigure={(tool, rules) => {
            configure.mutate(
              { toolId: tool.toolId, ...rules },
              {
                onError: (failure) => {
                  toast.add({
                    type: "error",
                    title: `We couldn't change ${tool.name}`,
                    description:
                      isDefinedError(failure) &&
                      failure.code === "TOOL_INPUT_UNSUPPORTED"
                        ? `${failure.message}.`
                        : "Try again.",
                  });
                },
              }
            );
          }}
          onRefresh={() => {
            refresh.mutate(
              { mcpServerId: server.mcpServerId },
              {
                onSuccess: ({ sync }) => {
                  toast.add({
                    type: "success",
                    title: `${server.name} refreshed`,
                    description: syncSummary(sync),
                  });
                },
                onError: (failure) => {
                  toast.add({
                    type: "error",
                    title: `We couldn't refresh ${server.name}`,
                    description:
                      isDefinedError(failure) &&
                      failure.code === "MCP_SERVER_UNREACHABLE"
                        ? `${failure.message}. Check that the server is running and its address is right.`
                        : "Try again.",
                  });
                },
              }
            );
          }}
          onRemove={() => {
            remove.mutate(
              { mcpServerId: server.mcpServerId },
              {
                onSuccess: () => {
                  toast.add({
                    type: "success",
                    title: `${server.name} removed`,
                  });
                },
                onError: () => {
                  toast.add({
                    type: "error",
                    title: `We couldn't remove ${server.name}`,
                    description: "Try again.",
                  });
                },
              }
            );
          }}
          savingToolId={configure.isPending ? configure.variables.toolId : null}
          server={server}
        />
      ))}
    </McpServersSection>
  );
};
