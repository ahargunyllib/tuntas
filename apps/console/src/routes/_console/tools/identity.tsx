import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_console/tools/identity")({
  beforeLoad: () => {
    redirect({ to: "/settings/identity", throw: true });
  },
});
