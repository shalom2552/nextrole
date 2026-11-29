import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  page?: () => ReactElement;
  pages?: readonly [PageRoute, ...PageRoute[]];
  phoneTab?: boolean;
}

export interface PageRoute {
  path: string;
  page: () => ReactElement;
}

export interface NavSection {
  label: string;
  items: readonly NavItem[];
}

export interface Nav {
  sections: readonly NavSection[];
  footer: readonly NavItem[];
}

export interface PhoneNav {
  tabs: NavItem[];
  more: NavItem[];
}

export function phoneNav(nav: Nav): PhoneNav {
  const items = [...nav.sections.flatMap((section) => section.items), ...nav.footer];
  return { tabs: items.filter((item) => item.phoneTab), more: items.filter((item) => !item.phoneTab) };
}

export function navLink(item: NavItem, pathname: string): { to: string; replace: boolean } {
  const to = item.pages?.[0].path ?? item.path;
  return { to, replace: pathname === to };
}

export function isCurrent(item: NavItem, pathname: string): boolean {
  return pathname === item.path || (item.path !== "/" && pathname.startsWith(`${item.path}/`));
}

export function currentItem(items: readonly NavItem[], pathname: string): NavItem | undefined {
  return items.filter((item) => isCurrent(item, pathname)).toSorted((a, b) => b.path.length - a.path.length)[0];
}
