import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { BusinessAdminMenuContainer } from "@/features/sign-in/containers/business-admin-menu-container";
import { signInStatusQuery } from "@/features/sign-in/utils/sign-in-status-query";
import { ServerStatusContainer } from "@/features/system/containers/server-status-container";
import { AppSidebar } from "@/shared/components/app-sidebar";
import { ThemeToggle } from "@/shared/components/theme-toggle";
import { Badge } from "@/shared/components/ui/badge";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/shared/components/ui/sidebar";
import { usesMockServer } from "@/shared/lib/orpc";

const ConsoleLayout = () => (
  <SidebarProvider>
    <AppSidebar footer={<BusinessAdminMenuContainer />} />
    <SidebarInset>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
        <SidebarTrigger className="-ml-1" />
        <div className="ml-auto flex items-center gap-3">
          {usesMockServer ? <Badge variant="outline">Mock data</Badge> : null}
          <ServerStatusContainer />
          <ThemeToggle />
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-8 p-6">
        <Outlet />
      </div>
    </SidebarInset>
  </SidebarProvider>
);

export const Route = createFileRoute("/_console")({
  beforeLoad: async ({ context }) => {
    const status = await context.queryClient
      .query(signInStatusQuery)
      .catch(() => null);

    if (status?.status !== "signed_in") {
      redirect({ to: "/sign-in", throw: true });
    }
  },
  component: ConsoleLayout,
});
