import { Link, useLocation } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PageNavItem {
  label: string;
  icon?: LucideIcon;
  to: string;
  // Other paths the item is current on, when it stands for several routes.
  under?: readonly string[];
}

export interface PageNavProps {
  label: string;
  items: readonly PageNavItem[];
  className?: string;
}

export function PageNav({ label, items, className }: PageNavProps) {
  const { pathname } = useLocation();

  return (
    <nav aria-label={label} className={className}>
      <ul className="flex h-bar items-center gap-rail-gap overflow-x-auto [scrollbar-width:none] @rail-beside/main:h-auto @rail-beside/main:flex-col @rail-beside/main:items-stretch @rail-beside/main:overflow-visible">
        {items.map((item) => {
          const current = [item.to, ...(item.under ?? [])].some((path) => pathname === path || pathname.startsWith(`${path}/`));
          const classes = cn(
            buttonVariants({ variant: "ghost" }),
            "h-nav-item shrink-0 gap-nav-gap rounded-item px-nav-item-x text-nav @rail-beside/main:w-full @rail-beside/main:justify-start",
            current ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-row-hover",
          );
          return (
            <li key={item.to}>
              <ScrollIntoViewWhen current={current}>
                <Link to={item.to} data-slot="page-nav-link" aria-current={current ? "page" : undefined} className={classes}>
                  {item.icon && <item.icon />}
                  {item.label}
                </Link>
              </ScrollIntoViewWhen>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ScrollIntoViewWhen({ current, children }: { current: boolean; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);
  return (
    <span ref={ref} className="contents">
      {children}
    </span>
  );
}
