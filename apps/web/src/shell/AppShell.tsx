import { copy } from "@nextrole/shared";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { BriefcaseBusinessIcon } from "lucide-react";
import { type CSSProperties, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { mainColumnSelector, pageScrollerProps } from "@/components/page-scroller";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { placeOnMainPanel } from "../undo/undo";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useBelow } from "../hooks/use-below";
import { isCurrent, type Nav, type NavItem, type NavSection, navLink } from "./nav";
import { PhoneNav } from "./PhoneNav";

interface AppShellProps {
  nav: Nav;
}

type ShellLevel = "phone" | "rail" | "full";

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
  const content = useRef<HTMLElement>(null);
  useLayoutEffect(placeOnMainPanel, []);
  return (
    <TooltipProvider>
      <SidebarProvider
        open={expanded && level === "full"}
        onOpenChange={(open) => level === "full" && setExpanded(open)}
        className="pr-safe-right pl-safe-left md:h-svh"
        style={sidebarWidths}
      >
        <Button
          variant="outline"
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-inset focus-visible:left-inset focus-visible:z-50"
          onClick={() => (content.current?.querySelector<HTMLElement>(mainColumnSelector) ?? content.current)?.focus()}
        >
          {copy.app.nav.skipToContent}
        </Button>
        {level !== "phone" && (
          <Sidebar variant="inset" collapsible="icon" className="data-[side=left]:left-safe-left p-0 group-data-[collapsible=icon]:w-sidebar-icon">
            {/* The header reaches as low as the page bar beside it, so the app's name centers on the page's title. The
                rail has one head at every width: the app's mark, with the toggle under it while collapsed. */}
            <SidebarHeader className="h-sidebar-header flex-row items-center justify-between px-sidebar-x pt-inset pb-0 group-data-[collapsible=icon]:justify-center">
              <Brand />
              {level === "full" && expanded && <SidebarToggle label={copy.app.nav.hideSidebar} />}
            </SidebarHeader>
            {level === "full" && !expanded && (
              <div className="flex justify-center px-sidebar-x">
                <SidebarToggle label={copy.app.nav.showSidebar} />
              </div>
            )}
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
        <SidebarInset ref={content} tabIndex={-1} {...pageScrollerProps} className={panelClasses}>
          <UnsavedChangesGuard saveOnLeave>
            <Outlet />
          </UnsavedChangesGuard>
        </SidebarInset>
        {level === "phone" && <PhoneNav nav={nav} />}
      </SidebarProvider>
    </TooltipProvider>
  );
}

function SidebarToggle({ label }: { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <SidebarTrigger className="text-muted-foreground" label={label} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function Brand() {
  return (
    <span className="flex min-w-0 items-center gap-nav-gap px-brand-x text-page-title text-foreground">
      <span aria-hidden className="flex size-brand shrink-0 items-center justify-center rounded-item bg-primary text-primary-foreground">
        <BriefcaseBusinessIcon className="size-brand-icon" />
      </span>
      <span className="truncate group-data-[collapsible=icon]:sr-only">{copy.app.appName}</span>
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
// current one keeps its weight, or its text would shift as it takes the mark.
const navButton =
  "h-nav-item hover:bg-row-hover data-active:hover:bg-sidebar-accent gap-nav-gap rounded-item px-nav-item-x text-nav group-data-[collapsible=icon]:size-auto! group-data-[collapsible=icon]:h-nav-item! group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:px-nav-item-x!";

function NavMenu({ items }: { items: readonly NavItem[] }) {
  const { pathname } = useLocation();
  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.path}>
          <SidebarMenuButton asChild isActive={isCurrent(item, pathname)} tooltip={item.label} className={navButton}>
            <Link {...navLink(item, pathname)}>
              <item.icon />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}
