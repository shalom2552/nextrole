import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { PageNav, type PageNavProps } from "./PageNav";
import { sectionAnchor } from "./section-anchor";

// One layout per page kind; below `lg` every layout is the same single column.
//   collection: lists, boards, calendars; as wide as the screen allows.
//   record: one record's page; wide enough for two columns of fields.
//   config: Customize, Settings; a nav rail beside cards at their stock width, anchored left.
type PageLayout = { layout: "collection" | "record"; nav?: never } | { layout: "config"; nav: Omit<PageNavProps, "className"> };

// The page one level up (a record's list): the breadcrumb's first step, before the title.
export interface PageParent {
  to: string;
  label: string;
}

type PageProps = PageLayout & {
  title: string;
  parent?: PageParent;
  actions?: readonly Action[];
  children: ReactNode;
};

const column = "mx-auto flex w-full max-w-3xl flex-col gap-sections p-page";
const pageTitle = "min-w-0 truncate text-page-title";

export function Page({ title, parent, actions = [], children, ...layout }: PageProps) {
  return (
    <>
      <header className="sticky top-0 z-20 flex h-bar shrink-0 items-center gap-2 border-b bg-background px-2 md:px-page">
        <SidebarTrigger className="md:hidden" />
        {parent ? <PageBreadcrumb parent={parent} title={title} /> : <h1 className={pageTitle}>{title}</h1>}
        {actions.length > 0 && <Actions actions={actions} className="ml-auto" />}
      </header>
      {layout.layout === "config" ? (
        // At `lg` the rail sits against the panel's left edge with a border down its side, the cards beside it
        // (decisions D47). The rail's wrapper only draws that border; below `lg` it drops out so the nav sticks.
        <div className="w-full lg:grid lg:flex-1 lg:grid-cols-[var(--spacing-rail)_minmax(0,var(--container-3xl))] lg:gap-x-page lg:pr-page">
          <div className="max-lg:contents lg:border-r">
            <PageNav {...layout.nav} className="sticky top-bar z-10 border-b bg-background px-page lg:border-b-0 lg:p-page" />
          </div>
          <div className={cn(column, "lg:mx-0 lg:px-0")}>{children}</div>
        </div>
      ) : (
        <div className={cn(column, layout.layout === "collection" ? "lg:max-w-(--breakpoint-2xl)" : "lg:max-w-6xl")}>{children}</div>
      )}
    </>
  );
}

// `Parent / Title` on one line: the parent and separator stay whole, the title truncates.
function PageBreadcrumb({ parent, title }: { parent: PageParent; title: string }) {
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap text-page-title">
        <BreadcrumbItem className="shrink-0">
          <BreadcrumbLink asChild>
            <Link to={parent.to}>{parent.label}</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="shrink-0">/</BreadcrumbSeparator>
        <BreadcrumbItem className="min-w-0">
          <h1 aria-current="page" className={cn(pageTitle, "text-foreground")}>
            {title}
          </h1>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

interface PageSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

// A titled group of cards.
export function PageSection({ id, title, children }: PageSectionProps) {
  const anchor = sectionAnchor(id);
  const headingId = `${anchor}-heading`;
  return (
    // Lands a page padding below the page bar, and below `lg` below PageNav's bar under it (also `h-bar`), when PageNav
    // jumps here; PageNav also reads it.
    <section
      id={anchor}
      aria-labelledby={headingId}
      className="flex scroll-mt-[calc(var(--spacing-bar)*2+var(--spacing-page))] flex-col gap-cards lg:scroll-mt-[calc(var(--spacing-bar)+var(--spacing-page))]"
    >
      <h2 id={headingId} className="text-section-title text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}
