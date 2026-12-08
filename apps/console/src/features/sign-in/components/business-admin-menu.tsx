import type { BusinessAdmin } from "@tuntas/contracts";
import { ChevronsUpDownIcon, LogOutIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/shared/components/ui/sidebar";

import { BusinessAdminAvatar } from "./business-admin-avatar";

interface BusinessAdminMenuProps {
  businessAdmin: BusinessAdmin;
  onSignOut: (() => void) | null;
  signingOut: boolean;
}

export const BusinessAdminMenu = ({
  businessAdmin,
  onSignOut,
  signingOut,
}: BusinessAdminMenuProps) => (
  <SidebarMenu>
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
          <BusinessAdminAvatar businessAdmin={businessAdmin} />
          <div className="grid flex-1 text-left leading-tight">
            <span className="truncate font-medium">{businessAdmin.name}</span>
            <span className="text-muted-foreground truncate text-xs">
              {businessAdmin.email}
            </span>
          </div>
          <ChevronsUpDownIcon className="ml-auto" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top">
          <DropdownMenuItem
            disabled={onSignOut === null || signingOut}
            onClick={onSignOut ?? undefined}
          >
            <LogOutIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  </SidebarMenu>
);
