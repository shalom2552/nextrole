import { Navigate } from "@tanstack/react-router";
import { useBelowRail } from "../hooks/use-below";
import { LinkRows } from "./LinkRows";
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
        <LinkRows rows={nav.items.map((item) => ({ to: item.to, label: item.label, icon: item.icon }))} />
      </nav>
    </Page>
  );
}
