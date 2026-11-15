import { Link, Navigate } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { useBelowRail } from "../hooks/use-below";
import { Page } from "./Page";
import type { PageNavProps } from "./PageNav";

interface SectionIndexProps {
  title: string;
  nav: Omit<PageNavProps, "className">;
}

// A config page's sections as a list page, for a window too narrow for the rail; wide, or with one section, the bare path opens the first.
export function SectionIndex({ title, nav }: SectionIndexProps) {
  const narrow = useBelowRail();
  if (!narrow || nav.items.length < 2) return <Navigate to={nav.items[0]?.to ?? "/"} replace />;
  return (
    <Page title={title} layout="collection">
      <nav aria-label={nav.label} className="px-bar-x py-panel-y">
        <ul className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          {nav.items.map((item) => (
            <li key={item.to} className="border-b last:border-b-0">
              <Link to={item.to} className="flex min-h-picker-item-phone items-center gap-nav-gap px-nav-item-x text-nav outline-none hover:bg-row-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset">
                {item.icon && <item.icon className="size-icon text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <ChevronRightIcon aria-hidden className="size-icon text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Page>
  );
}
