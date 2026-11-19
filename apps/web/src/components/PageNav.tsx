import { Link, useLocation } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type RefObject, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useScrollEdges } from "./scroll-edges";

export interface PageNavItem {
  label: string;
  icon?: LucideIcon;
  to: string;
  // Other paths the item is current on, when it stands for several routes.
  under?: readonly string[];
}

export const isCurrentItem = (pathname: string, item: PageNavItem) =>
  [item.to, ...(item.under ?? [])].some((path) => pathname === path || pathname.startsWith(`${path}/`));

// A row of tabs that scrolls sideways brings the current one into view.
export function useShownWhenCurrent(ref: RefObject<HTMLElement | null>, current: boolean) {
  useEffect(() => {
    if (!current) return;
    const scroll = () => ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    scroll();
    // The web font widens the tabs once it loads, which can push the current one back past the edge. jsdom has no fonts.
    let mounted = true;
    void document.fonts?.ready.then(() => {
      if (mounted) scroll();
    });
    return () => {
      mounted = false;
    };
  }, [ref, current]);
}

export interface PageNavProps {
  label: string;
  items: readonly PageNavItem[];
  className?: string;
}

export function PageNav({ label, items, className }: PageNavProps) {
  const { pathname } = useLocation();
  const row = useRef<HTMLUListElement>(null);
  const { more, measure } = useScrollEdges(row);

  return (
    <nav aria-label={label} className={className}>
      <ul ref={row} data-more={more} onScroll={measure} className="scroll-fade flex h-bar items-center gap-rail-gap overflow-x-auto [scrollbar-width:none] @rail-beside/config:h-auto @rail-beside/config:flex-col @rail-beside/config:items-stretch @rail-beside/config:overflow-visible">
        {items.map((item) => {
          const current = isCurrentItem(pathname, item);
          const classes = cn(
            "flex h-nav-item shrink-0 select-none items-center gap-nav-gap whitespace-nowrap rounded-item px-nav-item-x text-nav transition-colors [&_svg]:size-control-icon [&_svg]:shrink-0 @rail-beside/config:w-full",
            current ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-row-hover hover:text-foreground active:bg-muted",
          );
          return (
            <li key={item.to}>
              <PageNavLink item={item} current={current} className={classes} />
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function PageNavLink({ item, current, className }: { item: PageNavItem; current: boolean; className: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useShownWhenCurrent(ref, current);
  return (
    <Link ref={ref} to={item.to} data-slot="page-nav-link" aria-current={current ? "page" : undefined} className={className}>
      {item.icon && <item.icon />}
      {item.label}
    </Link>
  );
}
