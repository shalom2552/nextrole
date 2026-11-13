import { Link, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { PageNav, type PageNavProps } from "./PageNav";
import { sectionAnchor } from "./section-anchor";

type PageLayout = { layout: "collection" | "record"; nav?: never } | { layout: "config"; nav: Omit<PageNavProps, "className"> };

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

const collection = "mx-auto flex w-full max-w-collection flex-col gap-sections";
const record =
  "mx-auto flex w-full max-w-column flex-col gap-sections px-record-phone-x pt-record-phone-y pb-record-phone-bottom md:px-record-x md:pt-record-y md:pb-record-bottom lg:max-w-record";
const pageTitle = "min-w-0 truncate text-page-title";
const belowBar = "top-[calc(var(--spacing-bar)+var(--spacing-safe-top))]";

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
        // The page scrolls as a whole, like every other page; the nav sticks under the bar so it stays in reach. The
        // rail sits beside the panel when the main panel has the room, else above it.
        <div data-slot="config-page" className="flex w-full flex-col @rail-beside/main:flex-row">
          <PageNav
            {...layout.nav}
            className={cn(
              "sticky z-10 shrink-0 border-b bg-background px-bar-x @rail-beside/main:w-rail @rail-beside/main:self-start @rail-beside/main:border-b-0 @rail-beside/main:px-rail-x @rail-beside/main:py-rail-y",
              belowBar,
            )}
          />
          <div className="m-panel-margin flex-1 rounded-panel border bg-card @rail-beside/main:ml-0">
            <div className="flex max-w-panel flex-col gap-sections px-panel-x py-panel-y">{children}</div>
          </div>
        </div>
      ) : (
        <div className={layout.layout === "collection" ? collection : record}>{children}</div>
      )}
    </>
  );
}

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
  description?: string;
  children: ReactNode;
}

export function PageSection({ id, title, description, children }: PageSectionProps) {
  const anchor = sectionAnchor(id);
  const headingId = `${anchor}-heading`;
  return (
    // When PageNav jumps here, lands where the first section sits: the panel's top padding below the sticky bar, and
    // below the nav too when it sits above the panel. PageNav also reads it.
    <section
      id={anchor}
      aria-labelledby={headingId}
      className="flex scroll-mt-[calc(var(--spacing-bar)+var(--spacing-safe-top)+var(--spacing-panel-y))] flex-col gap-cards @max-rail-beside/main:scroll-mt-[calc(2*var(--spacing-bar)+var(--spacing-hairline)+var(--spacing-safe-top)+var(--spacing-panel-y))]"
    >
      <div className="flex flex-col gap-chips">
        <h2 id={headingId} className="text-section-title">
          {title}
        </h2>
        {description && <p className="max-w-prose text-help text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
