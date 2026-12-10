import { Link, useRouterState } from "@tanstack/react-router";
import {
  BookOpenIcon,
  ComponentIcon,
  HouseIcon,
  MessagesSquareIcon,
  SettingsIcon,
  TicketIcon,
  WrenchIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { TuntasLockup } from "@/shared/components/tuntas-lockup";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/shared/components/ui/sidebar";

interface NavItem {
  to:
    | "/"
    | "/tickets"
    | "/conversations"
    | "/knowledge"
    | "/tools"
    | "/settings"
    | "/components";
  label: string;
  icon: LucideIcon;
}

interface NavGroup {
  label: string | null;
  items: NavItem[];
}

const developmentGroup: NavGroup = {
  label: "Development",
  items: [{ to: "/components", label: "Components", icon: ComponentIcon }],
};

const navGroups: NavGroup[] = [
  {
    label: null,
    items: [{ to: "/", label: "Home", icon: HouseIcon }],
  },
  {
    label: "Monitor",
    items: [
      { to: "/tickets", label: "Tickets", icon: TicketIcon },
      {
        to: "/conversations",
        label: "Conversations",
        icon: MessagesSquareIcon,
      },
    ],
  },
  {
    label: "Set up the AI",
    items: [
      { to: "/knowledge", label: "Knowledge", icon: BookOpenIcon },
      { to: "/tools", label: "Tools", icon: WrenchIcon },
      { to: "/settings", label: "Settings", icon: SettingsIcon },
    ],
  },
  ...(import.meta.env.DEV ? [developmentGroup] : []),
];

const isCurrent = (pathname: string, to: NavItem["to"]) =>
  to === "/" ? pathname === to : pathname.startsWith(to);

export const AppSidebar = ({ footer }: { footer: ReactNode }) => {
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
          <SidebarGroup key={group.label ?? "home"}>
            {group.label === null ? null : (
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      isActive={isCurrent(pathname, item.to)}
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
      <SidebarFooter>{footer}</SidebarFooter>
    </Sidebar>
  );
};
