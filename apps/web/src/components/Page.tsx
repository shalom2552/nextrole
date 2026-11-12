import { Link, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { PageNav, type PageNavProps } from "./PageNav";
import { sectionAnchor } from "./section-anchor";

// One layout per page kind; below `lg` every layout is the same single column.
//   collection: lists, boards, calendars; as wide as the screen allows, unpadded.
//   record: one record's page; wide enough for two columns of fields.
//   config: Customize, Settings; a nav rail beside cards at their stock width, anchored left.
type PageLayout = { layout: "collection" | "record"; nav?: never } | { layout: "config"; nav: Omit<PageNavProps, "className"> };

// The page one level up (a record's list): the breadcrumb's first step, before the title. A page with a parent also
// gets a back arrow, which returns to wherever the user came from.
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

const column = "mx-auto flex w-full max-w-column flex-col gap-sections p-page";
// Edge to edge: lists run their rows to the panel's sides and pad their own content.
const collection = "mx-auto flex w-full max-w-collection flex-col gap-sections";
const pageTitle = "min-w-0 truncate text-page-title";

export function Page({ title, parent, actions = [], children, ...layout }: PageProps) {
  return (
    <>
      <header className="sticky top-0 z-20 flex h-bar shrink-0 items-center gap-buttons border-b bg-background px-bar-x md:px-page">
        <SidebarTrigger className="text-muted-foreground md:hidden" />
        {parent && <BackButton parent={parent} />}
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
        <div className={layout.layout === "collection" ? collection : cn(column, "lg:max-w-record")}>{children}</div>
      )}
    </>
  );
}

// Back to the previous page in this tab's history, which may be a different list, a search or another record. Opened
// with no history in the app (a new tab, a bookmark), it goes to the parent instead.
function BackButton({ parent }: { parent: PageParent }) {
  const router = useRouter();
  const navigate = useNavigate();
  const canGoBack = useCanGoBack();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back"
          className="shrink-0 text-muted-foreground"
          onClick={() => (canGoBack ? router.history.back() : navigate({ to: parent.to }))}
        >
          <ArrowLeftIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Back</TooltipContent>
    </Tooltip>
  );
}

// `Parent > Title` on one line: the parent and separator stay whole, the title truncates. The parent reads quieter
// than the title.
function PageBreadcrumb({ parent, title }: { parent: PageParent; title: string }) {
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-inline text-nav">
        <BreadcrumbItem className="shrink-0">
          <BreadcrumbLink asChild className="text-muted-foreground">
            <Link to={parent.to}>{parent.label}</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="shrink-0 text-faint">
          <ChevronRightIcon />
        </BreadcrumbSeparator>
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
