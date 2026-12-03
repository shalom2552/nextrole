import { copy } from "@nextrole/shared";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { BriefcaseBusinessIcon, SearchIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useId, useMemo, useRef, useState } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { mainColumnSelector, pageScrollerProps } from "@/components/page-scroller";
import { CommandMenu } from "../commands/CommandMenu";
import { appCommands } from "../commands/commands";
import { CommandsProvider } from "../commands/context";
import { ariaKeys, menuChord, onMac } from "../commands/keys";
import { menuOpen } from "../commands/open";
import { ShortcutKeys } from "../commands/ShortcutKeys";
import { IconButton } from "../components/IconButton";
import { Kbd } from "../components/Kbd";
import { PageBarEnd } from "../components/Page";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { NotificationsBell } from "../notifications/NotificationsBell";
import { ProfileButton } from "../profile/ProfileButton";
import { profileNavItem } from "../profile/nav";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useBelow } from "../hooks/use-below";
import { currentItem, type Nav, type NavItem, type NavSection, navItems, navLink, sidebarButton } from "./nav";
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

const panelClasses =
  "@container/main min-w-0 max-md:pb-tab-bar-clear md:overflow-y-auto md:peer-data-[variant=inset]:m-inset md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-inset md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-0";

const sidebarWidths = {
  "--sidebar-width": "var(--spacing-sidebar)",
  "--sidebar-width-icon": "calc(var(--spacing-sidebar-icon) - var(--spacing) * 4)",
} as CSSProperties;

const collapsedKey = "sidebarCollapsed";

const openMenu = () => menuOpen.set(true);

const bell = <NotificationsBell />;

const phoneBarEnd = (
  <>
    <IconButton label={copy.app.commands.title} icon={SearchIcon} variant="outline" size="icon" onClick={openMenu} />
    {bell}
  </>
);

function ShellSidebarProvider({ full, children }: { full: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(() => storedValue(collapsedKey) !== "true");
  return (
    <SidebarProvider
      open={full && open}
      onOpenChange={(next) => {
        if (!full) return;
        setOpen(next);
        storeValue(collapsedKey, String(!next));
      }}
      className="pr-safe-right pl-safe-left md:h-svh"
      style={sidebarWidths}
    >
      {children}
    </SidebarProvider>
  );
}

export function AppShell({ nav }: AppShellProps) {
  const level = useShellLevel();
  const content = useRef<HTMLElement>(null);
  const full = level === "full";
  const sidebarItems = useMemo(() => [...navItems(nav), profileNavItem], [nav]);
  const commands = useMemo(() => appCommands(nav), [nav]);
  return (
    <CommandsProvider commands={commands}>
      <TooltipProvider>
        <ShellSidebarProvider full={full}>
          <Button
            variant="outline"
            className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-inset focus-visible:left-inset focus-visible:z-50"
            onClick={() => (content.current?.querySelector<HTMLElement>(mainColumnSelector) ?? content.current)?.focus()}
          >
            {copy.app.nav.skipToContent}
          </Button>
          {level !== "phone" && (
            <Sidebar variant="inset" collapsible="icon" className="data-[side=left]:left-safe-left p-0 group-data-[collapsible=icon]:w-sidebar-icon">
              <SidebarHeader className={cn("relative h-sidebar-header flex-row items-center px-sidebar-x pt-inset pb-0", full && "group/toggle")}>
                <Brand />
                {full && <SidebarToggle />}
              </SidebarHeader>
              <MenuBox />
              <SidebarContent className="group-data-[collapsible=icon]:overflow-auto">
                {nav.sections.map((section) => (
                  <NavGroup key={section.label} section={section} allItems={sidebarItems} />
                ))}
              </SidebarContent>
              <SidebarFooter className="px-sidebar-x">
                <NavMenu items={nav.footer} allItems={sidebarItems} />
                <ProfileButton allItems={sidebarItems} />
              </SidebarFooter>
            </Sidebar>
          )}
          <SidebarInset ref={content} tabIndex={-1} {...pageScrollerProps} className={panelClasses}>
            <PageBarEnd value={level === "phone" ? phoneBarEnd : bell}>
              <UnsavedChangesGuard saveOnLeave>
                <Outlet />
              </UnsavedChangesGuard>
            </PageBarEnd>
          </SidebarInset>
          {level === "phone" && <PhoneNav nav={nav} />}
          <CommandMenu />
          <ShortcutKeys />
        </ShellSidebarProvider>
      </TooltipProvider>
    </CommandsProvider>
  );
}

const collapsedShowsToggle = "group-data-[collapsible=icon]:group-hover/toggle:opacity-0 group-data-[collapsible=icon]:group-has-focus-visible/toggle:opacity-0";

function SidebarToggle() {
  const { state } = useSidebar();
  const label = state === "expanded" ? copy.app.nav.hideSidebar : copy.app.nav.showSidebar;
  return (
    <span
      data-sidebar-fade
      className="absolute top-inset right-sidebar-toggle flex h-bar items-center group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:group-hover/toggle:opacity-100 group-data-[collapsible=icon]:group-has-focus-visible/toggle:opacity-100"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <SidebarTrigger className="text-muted-foreground" label={label} />
        </TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    </span>
  );
}

function Brand() {
  return (
    <span className="flex min-w-0 items-center gap-nav-gap px-brand-x text-page-title text-foreground">
      <span
        aria-hidden
        data-sidebar-fade
        className={cn("flex size-brand shrink-0 items-center justify-center rounded-item bg-primary text-primary-foreground", collapsedShowsToggle)}
      >
        <BriefcaseBusinessIcon className="size-brand-icon" />
      </span>
      <span data-sidebar-fade className="truncate group-data-[collapsible=icon]:text-clip group-data-[collapsible=icon]:opacity-0">
        {copy.app.appName}
      </span>
    </span>
  );
}

function NavGroup({ section, allItems }: { section: NavSection; allItems: readonly NavItem[] }) {
  const labelId = useId();
  return (
    <SidebarGroup role="group" aria-labelledby={labelId} className="px-sidebar-x pt-nav-group-top pb-nav-group-bottom">
      <SidebarGroupLabel
        id={labelId}
        className="h-nav-label overflow-hidden whitespace-nowrap px-nav-item-x text-field-label text-faint group-data-[collapsible=icon]:-mt-nav-label"
      >
        {section.label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <NavMenu items={section.items} allItems={allItems} />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function MenuBox() {
  return (
    <SidebarMenu className="px-sidebar-x">
      <SidebarMenuItem>
        <SidebarMenuButton variant="outline" tooltip={copy.app.commands.title} aria-keyshortcuts={ariaKeys(menuChord, onMac())} onClick={openMenu} className={cn(navButton, "text-muted-foreground group-data-[collapsible=icon]:w-full!")}>
          <SearchIcon />
          <span data-sidebar-fade className="min-w-0 flex-1 truncate group-data-[collapsible=icon]:text-clip group-data-[collapsible=icon]:opacity-0">
            {copy.app.commands.title}
          </span>
          <Kbd aria-hidden data-sidebar-fade chord={menuChord} className="group-data-[collapsible=icon]:opacity-0" />
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

const navButton = cn(sidebarButton, "h-nav-item px-nav-item-x text-nav group-data-[collapsible=icon]:h-nav-item! group-data-[collapsible=icon]:px-nav-item-x!");

function NavMenu({ items, allItems }: { items: readonly NavItem[]; allItems: readonly NavItem[] }) {
  const { pathname } = useLocation();
  const current = currentItem(allItems, pathname);
  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.path}>
          <SidebarMenuButton asChild isActive={item === current} tooltip={item.label} className={navButton}>
            <Link {...navLink(item, pathname)}>
              <item.icon />
              <span data-sidebar-fade className="group-data-[collapsible=icon]:text-clip group-data-[collapsible=icon]:opacity-0">
                {item.label}
              </span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}
