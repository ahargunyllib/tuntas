import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Tool } from "@tuntas/contracts";

import {
  LoadError,
  LoadingState,
  NotFoundState,
} from "@/shared/components/query-state";
import { Button } from "@/shared/components/ui/button";
import { orpc } from "@/shared/lib/orpc";

import { ToolFormCard } from "../components/tool-form-card";
import { useEditToolForm } from "../hooks/use-edit-tool-form";

const EditToolForm = ({ tool }: { tool: Tool }) => {
  const { form, isSaving, submitError } = useEditToolForm(tool);

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-title font-mono">{tool.name}</h1>
        <p className="text-muted-foreground max-w-2xl">
          Change what the AI sends, where it sends it, and how much it may do on
          its own.
        </p>
      </div>
      <ToolFormCard
        form={form}
        isSaving={isSaving}
        mode={{
          kind: "edit",
          storedHeaderNames: tool.credentialHeaderNames,
        }}
        submitError={submitError}
      />
    </>
  );
};

export const EditToolContainer = ({ toolId }: { toolId: string }) => {
  const tools = useQuery(orpc.console.tools.list.queryOptions());

  if (tools.isPending) {
    return <LoadingState label="Loading the tool…" />;
  }

  if (tools.isError) {
    return <LoadError title="We couldn't load the tool" />;
  }

  const tool = tools.data.find((candidate) => candidate.toolId === toolId);

  return tool === undefined ? (
    <NotFoundState
      description="It may have been deleted, or the link is incomplete."
      title="We couldn't find this tool"
    >
      <Button render={<Link to="/tools" />} variant="outline">
        See all tools
      </Button>
    </NotFoundState>
  ) : (
    <EditToolForm key={tool.toolId} tool={tool} />
  );
};
