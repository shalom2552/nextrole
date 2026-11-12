import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";

// An entry opens its `page`, or with `pages` (sub-routes such as tabs) its first one; with neither, a placeholder.
// `phoneTab` puts it on the phone's tab bar; every other entry sits in the phone's More sheet.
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

// The app's whole nav, in order: the sidebar's groups, then its footer. The sidebar and the phone's tab bar and More
// sheet all draw from it.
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

// An entry is current on its own path and on every path under it (sub-routes, records).
export function isCurrent(item: NavItem, pathname: string): boolean {
  return pathname === item.path || (item.path !== "/" && pathname.startsWith(`${item.path}/`));
}
