import { createFileRoute } from "@tanstack/react-router";

import { ServerStatusContainer } from "@/features/system/containers/server-status-container";

const HomePage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Home</h1>
      <p className="text-muted-foreground">
        Manage what the AI knows and how it works for your business.
      </p>
    </div>
    <ServerStatusContainer />
  </>
);

export const Route = createFileRoute("/_console/")({
  component: HomePage,
});
