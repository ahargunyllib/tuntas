import { createFileRoute } from "@tanstack/react-router";

import { ServerStatusContainer } from "@/features/system/containers/server-status-container";

const HomePage = () => (
  <>
    <h1 className="title">tuntas</h1>
    <ServerStatusContainer />
  </>
);

export const Route = createFileRoute("/")({
  component: HomePage,
});
