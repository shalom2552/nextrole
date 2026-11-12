import { Link, Outlet, useLocation } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Fragment, type ReactElement, useId } from "react";
import { pageScrollerProps } from "@/components/page-scroller";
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
  SidebarSeparator,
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

// From `md` the content is a rounded panel inset on the sidebar color, and the page scrolls inside it; below `md` it is
// full-bleed and the document scrolls (decisions D46). `min-w-0` lets the panel shrink below its content's width, so a
// wide table scrolls in its own frame instead of the page scrolling sideways.
const panelClasses =
  "min-w-0 md:overflow-y-auto md:peer-data-[variant=inset]:m-inset md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-inset md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-inset";

export function AppShell({ sections, footer }: AppShellProps) {
  return (
    <TooltipProvider>
      <SidebarProvider className="md:h-svh">
        <Sidebar variant="inset" collapsible="icon">
          <SidebarHeader className="h-bar flex-row items-center justify-between">
            <span className="px-2 text-page-title group-data-[collapsible=icon]:hidden">JobTracker</span>
            <SidebarTrigger />
          </SidebarHeader>
          <SidebarContent>
            {sections.map((section, index) => (
              <Fragment key={section.label}>
                {index > 0 && <NavSeparator />}
                <NavGroup section={section} />
              </Fragment>
            ))}
          </SidebarContent>
          <NavSeparator />
          <SidebarFooter>
            <NavMenu items={footer} />
          </SidebarFooter>
        </Sidebar>
        <SidebarInset {...pageScrollerProps} className={panelClasses}>
          <Outlet />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

// The generated separator's `w-auto` loses to its primitive's `data-horizontal:w-full`, so with its side margins it
// would stick out past the sidebar's right edge.
function NavSeparator() {
  return <SidebarSeparator className="data-horizontal:w-auto" />;
}

function NavGroup({ section }: { section: NavSection }) {
  const labelId = useId();
  return (
    <SidebarGroup role="group" aria-labelledby={labelId}>
      <SidebarGroupLabel id={labelId} className="text-field-label text-faint">
        {section.label}
      </SidebarGroupLabel>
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
