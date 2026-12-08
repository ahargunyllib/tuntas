import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";

export interface RouterAppContext {
  queryClient: QueryClient;
}

const RootComponent = () => (
  <main className="page">
    <Outlet />
  </main>
);

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
});
