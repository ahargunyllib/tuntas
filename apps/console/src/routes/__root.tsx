import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";

import { AppSidebar } from "@/shared/components/app-sidebar";
import { ThemeToggle } from "@/shared/components/theme-toggle";
import { Badge } from "@/shared/components/ui/badge";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/shared/components/ui/sidebar";
import { usesMockServer } from "@/shared/lib/orpc";

export interface RouterAppContext {
  queryClient: QueryClient;
}

const RootComponent = () => (
  <SidebarProvider>
    <AppSidebar />
    <SidebarInset>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
        <SidebarTrigger className="-ml-1" />
        <div className="ml-auto flex items-center gap-3">
          {usesMockServer ? <Badge variant="outline">Mock data</Badge> : null}
          <ThemeToggle />
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-8 p-6">
        <Outlet />
      </div>
    </SidebarInset>
  </SidebarProvider>
);

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
});
