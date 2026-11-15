import { Link, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { appName } from "@/lib/app-name";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { PageNav, type PageNavProps } from "./PageNav";
import { useBelowRail } from "../hooks/use-below";
import { sectionAnchor } from "./section-anchor";

type PageLayout =
  | { layout: "collection" | "record"; nav?: never; section?: never }
  | { layout: "config"; nav: Omit<PageNavProps, "className">; section: ConfigSection };

// Below `rail-beside` a config page's sections open from an index page (`SectionIndex`): each one has a back arrow to it.
export interface ConfigSection {
  title: string;
  index: string;
}

export interface PageParent {
  to: string;
  label: string;
}

type PageProps = PageLayout & {
  title: string;
  documentTitle?: string;
  parent?: PageParent;
  actions?: readonly Action[];
  children: ReactNode;
};

const collection = "mx-auto flex w-full max-w-collection flex-col gap-sections";
const record =
  "mx-auto flex w-full max-w-column flex-col gap-sections px-record-phone-x pt-record-phone-y pb-record-phone-bottom md:px-record-x md:pt-record-y md:pb-record-bottom lg:max-w-record";
const pageTitle = "min-w-0 truncate text-page-title";

export function Page({ title: pageTitleText, documentTitle, parent: given, actions = [], children, ...layout }: PageProps) {
  const narrow = useBelowRail();
  const indexed = layout.layout === "config" && narrow && layout.nav.items.length > 1;
  const asSection = indexed;
  const title = asSection ? layout.section.title : pageTitleText;
  const parent = asSection ? { to: layout.section.index, label: pageTitleText } : given;
  const parentLabel = parent?.label;
  useEffect(() => {
    document.title = (documentTitle ? [documentTitle, appName] : [title, parentLabel, appName]).filter(Boolean).join(" - ");
  }, [title, documentTitle, parentLabel]);
  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-20 flex h-bar-clear shrink-0 pt-safe-top items-center gap-buttons border-b bg-background",
          parent ? "px-bar-x md:px-page" : "px-page",
        )}
      >
        {parent && <BackButton parent={parent} />}
        {parent ? <PageBreadcrumb parent={parent} title={title} /> : <h1 className={pageTitle}>{title}</h1>}
        {actions.length > 0 && <Actions actions={actions} className="ml-auto" />}
      </header>
      {layout.layout === "config" ? (
        // The page scrolls as a whole, like every other page; the nav sticks under the bar so it stays in reach. The
        // rail sits beside the sections when the main panel has the room, else above them. The sections hold no surface of
        // their own: the cards sit straight on the main panel.
        <div data-slot="config-page" className="flex w-full flex-1 flex-col @rail-beside/main:flex-row">
          {!narrow && <PageNav
            {...layout.nav}
            className="sticky top-bar-clear z-10 shrink-0 border-b bg-background px-bar-x @rail-beside/main:w-rail @rail-beside/main:self-start @rail-beside/main:border-b-0 @rail-beside/main:px-rail-x @rail-beside/main:py-rail-y"
          />}
          <div className="flex max-w-panel flex-1 flex-col gap-sections px-panel-x py-panel-y">
            {children}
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
    <section id={anchor} aria-labelledby={headingId} className="flex flex-col gap-cards">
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
