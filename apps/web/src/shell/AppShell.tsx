import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { BriefcaseBusinessIcon } from "lucide-react";
import { type CSSProperties, useId, useState } from "react";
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
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useBelow } from "../hooks/use-below";
import { isCurrent, type Nav, type NavItem, type NavSection } from "./nav";
import { PhoneNav } from "./PhoneNav";

interface AppShellProps {
  nav: Nav;
}

export type ShellLevel = "phone" | "rail" | "full";

// The app's nav by the window's width, on the same breakpoints as the `md:` and `lg:` classes: below `md` the phone's
// tab bar, from `md` the sidebar as an icon rail, from `lg` the full sidebar, which its toggle can still collapse.
export function useShellLevel(): ShellLevel {
  const phone = useBelow("md");
  const narrow = useBelow("lg");
  return phone ? "phone" : narrow ? "rail" : "full";
}

// From `md` the content is a rounded, outlined panel inset on the sidebar color, and the page scrolls inside it; below
// `md` it is full-bleed, the document scrolls, and it ends clear of the phone's tab bar. `min-w-0` lets the panel
// shrink below its content's width, so a wide table scrolls in its own frame instead of the page scrolling sideways.
// It is the `main` container, so pages lay out by the room they have, whatever the sidebar takes.
const panelClasses =
  "@container/main min-w-0 max-md:pb-tab-bar-clear md:overflow-y-auto md:peer-data-[variant=inset]:m-inset md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-inset md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-0";

// The generated inset sidebar leaves `--spacing(4)` beside its icon width for padding it no longer has here.
const sidebarWidths = {
  "--sidebar-width": "var(--spacing-sidebar)",
  "--sidebar-width-icon": "calc(var(--spacing-sidebar-icon) - var(--spacing) * 4)",
} as CSSProperties;

export function AppShell({ nav }: AppShellProps) {
  const level = useShellLevel();
  const [expanded, setExpanded] = useState(true);
  return (
    <TooltipProvider>
      <SidebarProvider
        open={expanded && level === "full"}
        onOpenChange={(open) => level === "full" && setExpanded(open)}
        className="md:h-svh"
        style={sidebarWidths}
      >
        {level !== "phone" && (
          <Sidebar variant="inset" collapsible="icon" className="p-0 group-data-[collapsible=icon]:w-sidebar-icon">
            <SidebarHeader className="h-sidebar-header flex-row items-center justify-between px-sidebar-x py-0 group-data-[collapsible=icon]:justify-center">
              {(level === "rail" || expanded) && <Brand />}
              {level === "full" && <SidebarTrigger className="text-muted-foreground" />}
            </SidebarHeader>
            <SidebarContent>
              {nav.sections.map((section) => (
                <NavGroup key={section.label} section={section} />
              ))}
            </SidebarContent>
            <SidebarFooter className="px-sidebar-x">
              <NavMenu items={nav.footer} />
            </SidebarFooter>
          </Sidebar>
        )}
        <SidebarInset {...pageScrollerProps} className={panelClasses}>
          <Outlet />
        </SidebarInset>
        {level === "phone" && <PhoneNav nav={nav} />}
      </SidebarProvider>
    </TooltipProvider>
  );
}

// The app's mark, over the nav icons' column, and its name beside it while the sidebar is open.
function Brand() {
  return (
    <span className="flex min-w-0 items-center gap-nav-gap px-brand-x text-page-title text-foreground">
      <span aria-hidden className="flex size-brand shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <BriefcaseBusinessIcon className="size-brand-icon" />
      </span>
      <span className="truncate group-data-[collapsible=icon]:sr-only">JobTracker</span>
    </span>
  );
}

function NavGroup({ section }: { section: NavSection }) {
  const labelId = useId();
  return (
    <SidebarGroup role="group" aria-labelledby={labelId} className="px-sidebar-x pt-nav-group-top pb-nav-group-bottom">
      <SidebarGroupLabel
        id={labelId}
        className="h-nav-label px-nav-item-x text-field-label text-faint group-data-[collapsible=icon]:-mt-nav-label"
      >
        {section.label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <NavMenu items={section.items} />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

// An entry keeps one size and padding open or collapsed, so its icon never moves; collapsed, only the icon fits. The
// current one reads bold, as in the design reference.
const navButton =
  "h-nav-item gap-nav-gap px-nav-item-x text-nav data-active:font-bold group-data-[collapsible=icon]:size-auto! group-data-[collapsible=icon]:h-nav-item! group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:px-nav-item-x!";

function NavMenu({ items }: { items: readonly NavItem[] }) {
  const { pathname } = useLocation();
  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.path}>
          <SidebarMenuButton asChild isActive={isCurrent(item, pathname)} tooltip={item.label} className={navButton}>
            <Link to={item.path}>
              <item.icon />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}
