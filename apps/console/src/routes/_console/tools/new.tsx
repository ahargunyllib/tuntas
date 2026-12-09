import { createFileRoute } from "@tanstack/react-router";

import { RegisterToolContainer } from "@/features/tools/containers/register-tool-container";

const NewToolPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Register a tool</h1>
      <p className="text-muted-foreground max-w-2xl">
        The AI calls it with the input you describe here and answers from its
        response.
      </p>
    </div>
    <RegisterToolContainer />
  </>
);

export const Route = createFileRoute("/_console/tools/new")({
  component: NewToolPage,
});
