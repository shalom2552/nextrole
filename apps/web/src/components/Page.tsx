import { Link, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { pageScrollerProps } from "./page-scroller";
import { PageNav, type PageNavProps } from "./PageNav";
import { sectionAnchor } from "./section-anchor";

// One layout per page kind; below `lg` the collection and record layouts are the same single column.
//   collection: lists, boards, calendars; as wide as the screen allows, unpadded.
//   record: one record's page; wide enough for two columns of fields.
//   config: Fields & lists, Settings; a nav rail beside a raised panel that holds the sections.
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

// Edge to edge: lists run their rows to the panel's sides and pad their own content.
const collection = "mx-auto flex w-full max-w-collection flex-col gap-sections";
// A record's page pads itself as the design reference's record pages do; on phones as its padded phone pages do, so
// the cards keep more of the narrow screen.
const record =
  "mx-auto flex w-full max-w-column flex-col gap-sections px-record-phone-x pt-record-phone-y pb-record-phone-bottom md:px-record-x md:pt-record-y md:pb-record-bottom lg:max-w-record";
const pageTitle = "min-w-0 truncate text-page-title";

export function Page({ title, parent, actions = [], children, ...layout }: PageProps) {
  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-20 flex h-[calc(var(--spacing-bar)+var(--spacing-safe-top))] shrink-0 pt-safe-top items-center gap-buttons border-b bg-background",
          parent ? "px-bar-x md:px-page" : "px-page",
        )}
      >
        {parent && <BackButton parent={parent} />}
        {parent ? <PageBreadcrumb parent={parent} title={title} /> : <h1 className={pageTitle}>{title}</h1>}
        {actions.length > 0 && <Actions actions={actions} className="ml-auto" />}
      </header>
      {layout.layout === "config" ? (
        // The bars, the rail and the panel's frame hold still; only the panel's content scrolls. From `md` the shell's
        // panel has a fixed height to fill; below `md` the document would scroll, so the page takes the window's
        // height above the tab bar. The rail sits beside the panel when the main panel has the room, else above it.
        <div
          data-slot="config-page"
          className="flex min-h-0 w-full flex-1 flex-col max-md:h-[calc(100dvh-var(--spacing-bar)-var(--spacing-safe-top)-var(--spacing-tab-bar-clear))] max-md:flex-none @rail-beside/main:flex-row"
        >
          <PageNav
            {...layout.nav}
            className="shrink-0 border-b px-bar-x @rail-beside/main:w-rail @rail-beside/main:self-start @rail-beside/main:border-b-0 @rail-beside/main:px-rail-x @rail-beside/main:py-rail-y"
          />
          <div
            {...pageScrollerProps}
            className="mx-panel-margin mb-panel-margin min-h-0 flex-1 overflow-y-auto rounded-panel border bg-card @rail-beside/main:mt-panel-margin @rail-beside/main:ml-0"
          >
            <div className="flex max-w-panel flex-col gap-sections px-panel-x py-panel-y">{children}</div>
          </div>
        </div>
      ) : (
        <div className={layout.layout === "collection" ? collection : record}>{children}</div>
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
    // When PageNav jumps here, lands where the first section sits: the config panel's top padding below its top.
    // PageNav also reads it.
    <section id={anchor} aria-labelledby={headingId} className="flex scroll-mt-panel-y flex-col gap-cards">
      <h2 id={headingId} className="text-section-title">
        {title}
      </h2>
      {children}
    </section>
  );
}
