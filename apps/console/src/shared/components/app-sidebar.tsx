import { Link, useRouterState } from "@tanstack/react-router";
import { ComponentIcon, HouseIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { TuntasLockup } from "@/shared/components/tuntas-lockup";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/shared/components/ui/sidebar";

interface NavItem {
  to: "/" | "/components";
  label: string;
  icon: LucideIcon;
}

const navGroups: { label: string; items: NavItem[] }[] = [
  { label: "Console", items: [{ to: "/", label: "Home", icon: HouseIcon }] },
  {
    label: "Development",
    items: [{ to: "/components", label: "Components", icon: ComponentIcon }],
  },
];

export const AppSidebar = () => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  return (
    <Sidebar>
      <SidebarHeader className="px-4 py-4">
        <Link aria-label="Home" className="text-brand w-fit" to="/">
          <TuntasLockup className="h-6 w-auto" />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      isActive={pathname === item.to}
                      render={<Link to={item.to} />}
                    >
                      <item.icon />
                      {item.label}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
};
