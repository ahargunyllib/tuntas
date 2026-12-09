import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { ToolsTable } from "../components/tools-table";

export const ToolsContainer = () => {
  const queryClient = useQueryClient();
  const tools = useQuery(orpc.console.tools.list.queryOptions());

  const remove = useMutation(
    orpc.console.tools.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.tools.list.key(),
        });
      },
    })
  );

  if (tools.isPending) {
    return <LoadingState label="Loading the tools…" />;
  }

  if (tools.isError) {
    return <LoadError title="We couldn't load the tools" />;
  }

  return (
    <ToolsTable
      deletingToolId={remove.isPending ? remove.variables.toolId : null}
      onDelete={(tool) => {
        remove.mutate(
          { toolId: tool.toolId },
          {
            onSuccess: () => {
              toast.add({ type: "success", title: `${tool.name} deleted` });
            },
            onError: () => {
              toast.add({
                type: "error",
                title: `We couldn't delete ${tool.name}`,
                description: "Try again.",
              });
            },
          }
        );
      }}
      tools={tools.data}
    />
  );
};
