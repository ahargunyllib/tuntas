import { createFileRoute } from "@tanstack/react-router";

import { ServerStatus } from "@/features/system/components/server-status";

const HomePage = () => (
  <>
    <h1 className="title">tuntas</h1>
    <ServerStatus />
  </>
);

export const Route = createFileRoute("/")({
  component: HomePage,
});
