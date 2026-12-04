import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "@/lib/utils";
import type { PageNavItem } from "../components/PageNav";

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  page?: () => ReactElement;
  pages?: readonly [PageRoute, ...PageRoute[]];
  phoneTab?: boolean;
  shortcut?: string;
  sections?: readonly PageNavItem[];
}

export interface PageRoute {
  path: string;
  page: () => ReactElement;
}

export interface NavSection {
  label: string;
  items: readonly NavItem[];
}

export interface EntityNav {
  records: readonly NavItem[];
  library: readonly NavItem[];
}

export interface Nav {
  sections: readonly NavSection[];
  footer: readonly NavItem[];
}

export interface MoreGroup {
  label?: string;
  items: NavItem[];
}

export interface PhoneNav {
  tabs: NavItem[];
  more: MoreGroup[];
}

export const navItems = (nav: Nav): NavItem[] => [...nav.sections.flatMap((section) => section.items), ...nav.footer];

export function phoneNav(nav: Nav): PhoneNav {
  const groups: MoreGroup[] = [...nav.sections.map(({ label, items }) => ({ label, items: [...items] })), { items: [...nav.footer] }];
  return {
    tabs: navItems(nav).filter((item) => item.phoneTab),
    more: groups.map((group) => ({ ...group, items: group.items.filter((item) => !item.phoneTab) })).filter((group) => group.items.length > 0),
  };
}

export const landingPath = (item: NavItem): string => item.pages?.[0].path ?? item.path;

export function navLink(item: NavItem, pathname: string): { to: string; replace: boolean } {
  const to = landingPath(item);
  return { to, replace: pathname === to };
}

export function isCurrent(item: NavItem, pathname: string): boolean {
  return pathname === item.path || (item.path !== "/" && pathname.startsWith(`${item.path}/`));
}

export function currentItem(items: readonly NavItem[], pathname: string): NavItem | undefined {
  return items.filter((item) => isCurrent(item, pathname)).toSorted((a, b) => b.path.length - a.path.length)[0];
}

export const sidebarButton = cn(
  "gap-nav-gap rounded-item py-0 hover:bg-row-hover data-active:hover:bg-sidebar-accent group-data-[collapsible=icon]:size-auto! group-data-[collapsible=icon]:p-0!",
);

export const navButton = cn(sidebarButton, "h-nav-item px-nav-item-x text-nav group-data-[collapsible=icon]:h-nav-item! group-data-[collapsible=icon]:px-nav-item-x!");
