import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { BriefcaseBusinessIcon } from "lucide-react";
import { type CSSProperties, useId } from "react";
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
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useBelow } from "../hooks/use-below";
import { isCurrent, type Nav, type NavItem, type NavSection } from "./nav";
import { PhoneNav } from "./PhoneNav";

interface AppShellProps {
  nav: Nav;
}

// From `md` the content is a rounded, outlined panel inset on the sidebar color, and the page scrolls inside it; below
// `md` it is full-bleed, the document scrolls, and it ends clear of the phone's tab bar. `min-w-0` lets the panel
// shrink below its content's width, so a wide table scrolls in its own frame instead of the page scrolling sideways.
const panelClasses =
  "min-w-0 max-md:pb-tab-bar-clear md:overflow-y-auto md:peer-data-[variant=inset]:m-inset md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-inset md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-inset";

const sidebarWidth = { "--sidebar-width": "var(--spacing-sidebar)" } as CSSProperties;

export function AppShell({ nav }: AppShellProps) {
  const phone = useBelow("md");
  return (
    <TooltipProvider>
      <SidebarProvider className="md:h-svh" style={sidebarWidth}>
        <Sidebar variant="inset" collapsible="icon">
          <SidebarHeader className="h-bar flex-row items-center justify-between">
            <span className="flex min-w-0 items-center gap-icon-label px-2 text-page-title group-data-[collapsible=icon]:hidden">
              <span aria-hidden className="flex size-brand shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <BriefcaseBusinessIcon className="size-icon" />
              </span>
              JobTracker
            </span>
            <SidebarTrigger className="text-muted-foreground" />
          </SidebarHeader>
          <SidebarContent>
            {nav.sections.map((section) => (
              <NavGroup key={section.label} section={section} />
            ))}
          </SidebarContent>
          <SidebarFooter>
            <NavMenu items={nav.footer} />
          </SidebarFooter>
        </Sidebar>
        <SidebarInset {...pageScrollerProps} className={panelClasses}>
          <Outlet />
        </SidebarInset>
        {phone && <PhoneNav nav={nav} />}
      </SidebarProvider>
    </TooltipProvider>
  );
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
          <SidebarMenuButton asChild isActive={isCurrent(item, pathname)} tooltip={item.label} className="h-nav-item text-nav">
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
