import { Link, useLocation, useRouter } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type MouseEvent, type ReactNode, type RefObject, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { focusMainColumnIfLost } from "./page-scroller";
import { focusLost } from "@/lib/focus-lost";
import { focusFirst } from "./return-focus";
import { useScrollEdges } from "./scroll-edges";

export interface PagePart {
  id: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
}

export interface PageNavItem {
  label: string;
  icon?: LucideIcon;
  to: string;
  search?: Record<string, string>;
  count?: number;
  under?: readonly string[];
  shortcut?: string;
  parts?: readonly PagePart[];
  content?: () => ReactNode;
}

export const isCurrentItem = (pathname: string, item: PageNavItem) => [item.to, ...(item.under ?? [])].some((path) => pathname === path || pathname.startsWith(`${path}/`));

export function useCurrentItem(items: readonly PageNavItem[]): number {
  const { pathname, search } = useLocation();
  const asked = search as Record<string, unknown>;
  let current = -1;
  let keys = -1;
  items.forEach((item, index) => {
    const wanted = Object.entries(item.search ?? {});
    if (wanted.length <= keys || !isCurrentItem(pathname, item) || !wanted.every(([key, value]) => asked[key] === value)) return;
    current = index;
    keys = wanted.length;
  });
  return current;
}

export function useShownWhenCurrent(ref: RefObject<HTMLElement | null>, current: boolean) {
  useEffect(() => {
    if (!current) return;
    const scroll = () => ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    scroll();
    let mounted = true;
    void document.fonts?.ready.then(() => {
      if (mounted) scroll();
    });
    return () => {
      mounted = false;
    };
  }, [ref, current]);
}

export const plainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

export function useFocusPanelAfterNavigate(current: boolean): (event: MouseEvent) => void {
  const router = useRouter();
  return (event) => {
    if (current || !plainClick(event)) return;
    const label = event.currentTarget.closest("nav")?.getAttribute("aria-label") ?? "";
    const byKey = event.detail === 0;
    const stop = router.subscribe("onRendered", () => {
      stop();
      if (!byKey) focusMainColumnIfLost();
      if (focusLost()) focusFirst([document.querySelector(`nav[aria-label="${CSS.escape(label)}"] [aria-current="page"]`)]);
    });
  };
}

export interface PageNavProps {
  label: string;
  items: readonly PageNavItem[];
  className?: string;
}

export function PageNav({ label, items, className }: PageNavProps) {
  const at = useCurrentItem(items);
  const row = useRef<HTMLUListElement>(null);
  const { more, measure } = useScrollEdges(row);

  return (
    <nav aria-label={label} className={className}>
      <ul
        ref={row}
        data-more={more}
        onScroll={measure}
        className="edge-fade flex h-bar items-center gap-rail-gap overflow-x-auto [scrollbar-width:none] @rail-beside/config:h-auto @rail-beside/config:flex-col @rail-beside/config:items-stretch @rail-beside/config:overflow-visible"
      >
        {items.map((item, index) => {
          const current = index === at;
          const classes = cn(
            "flex h-nav-item shrink-0 select-none items-center gap-nav-gap whitespace-nowrap rounded-item px-nav-item-x text-nav transition-colors [&_svg]:size-control-icon [&_svg]:shrink-0 @rail-beside/config:w-full",
            current ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-row-hover hover:text-foreground active:bg-muted",
          );
          return (
            <li key={item.label}>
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
  const focusPanel = useFocusPanelAfterNavigate(current);
  return (
    <Link
      ref={ref}
      to={item.to}
      search={item.search}
      activeOptions={{ exact: true }}
      replace
      data-slot="page-nav-link"
      aria-current={current ? "page" : undefined}
      className={className}
      onClick={focusPanel}
    >
      {item.icon && <item.icon />}
      {item.label}
    </Link>
  );
}
