import { Link, Outlet, useLocation } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

// An entry opens its `page`, or with `pages` (sub-routes such as tabs) its first one; with neither, a placeholder.
export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  page?: () => ReactElement;
  pages?: readonly [PageRoute, ...PageRoute[]];
}

export interface PageRoute {
  path: string;
  page: () => ReactElement;
}

// An entry is current on its own path and on every path under it (sub-routes, records).
function isCurrent(item: NavItem, pathname: string): boolean {
  return pathname === item.path || (item.path !== "/" && pathname.startsWith(`${item.path}/`));
}

export interface NavSection {
  label: string;
  items: readonly NavItem[];
}

interface AppShellProps {
  sections: readonly NavSection[];
  footer: readonly NavItem[];
}

export function AppShell({ sections, footer }: AppShellProps) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarHeader className="flex-row items-center justify-between">
            <span className="px-2 text-page-title group-data-[collapsible=icon]:hidden">JobTracker</span>
            <SidebarTrigger />
          </SidebarHeader>
          <SidebarContent>
            {sections.map((section) => (
              <NavGroup key={section.label} section={section} />
            ))}
          </SidebarContent>
          <SidebarFooter>
            <NavMenu items={footer} />
          </SidebarFooter>
        </Sidebar>
        <SidebarInset>
          <Outlet />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

function NavGroup({ section }: { section: NavSection }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="text-section-title">{section.label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <NavMenu items={section.items} />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function NavMenu({ items }: { items: readonly NavItem[] }) {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();

  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.path}>
          <SidebarMenuButton asChild isActive={isCurrent(item, pathname)} tooltip={item.label}>
            <Link to={item.path} onClick={() => setOpenMobile(false)}>
              <item.icon />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}
