import { copy } from "@nextrole/shared";
import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon, CloudOffIcon, LoaderCircleIcon } from "lucide-react";
import { createContext, type MouseEvent, type ReactNode, useContext, useEffect, useLayoutEffect, useState } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { useOnline, useRefreshFailed } from "../api/query-client";
import { cn } from "@/lib/utils";
import { Actions, type BarAction } from "./Actions";
import { backOr, useLeftAt } from "./history-trail";
import { SectionDescription, SidePanelContext } from "./page-parts";
import { IconButton } from "./IconButton";
import { PageNav, type PageNavProps, plainClick } from "./PageNav";
import { configScrollerProps, dashboardScrollerProps, recordMainScrollerProps, recordPanelScrollerProps, useInnerScrollsPage } from "./page-scroller";
import { sectionAnchor } from "./section-anchor";
import { TabPages } from "./TabPages";
import { useSavingToLeave } from "./UnsavedChangesGuard";

export type SectionsNav = Omit<PageNavProps, "className">;

type PageLayout =
  | { layout: "collection"; nav?: never; panel?: never; banner?: never; onContentWidth?: never }
  | { layout: "dashboard"; nav?: never; panel?: never; banner?: never; onContentWidth: (width: number) => void }
  | { layout: "fill"; nav?: never; panel?: never; banner?: never; onContentWidth?: never }
  | { layout: "record"; nav?: never; panel?: ReactNode; banner?: ReactNode; onContentWidth?: never }
  | { layout: "config"; nav: SectionsNav; panel?: never; banner?: never; onContentWidth?: never };

export interface PageParent {
  to: string;
  label: string;
}

type PageProps = PageLayout & {
  title: string;
  documentTitle?: readonly string[];
  parent?: PageParent;
  beside?: ReactNode;
  actions?: readonly BarAction[];
  children: ReactNode;
};

export interface BarParts {
  middle?: ReactNode;
  end: ReactNode;
}

const PageBarContext = createContext<BarParts>({ end: null });

export const PageBarParts = PageBarContext.Provider;

const collection = "mx-auto flex w-full min-w-0 max-w-collection flex-col gap-sections";
const pageTitle = "min-w-0 truncate text-page-title";

const home: PageParent = { to: "/", label: "" };

export function Page({ title, documentTitle, parent, beside, actions = [], children, ...layout }: PageProps) {
  const parentLabel = parent?.label;
  const back = parent ?? (layout.layout === "config" ? home : undefined);
  const tab = copy.app.tabTitle(documentTitle ?? [title, parentLabel ?? ""].filter(Boolean));
  const { middle, end } = useContext(PageBarContext);
  const [header, setHeader] = useState<HTMLElement | null>(null);
  const crowded = useCrowdedBar(header);
  useEffect(() => {
    document.title = tab;
  }, [tab]);
  return (
    <>
      <header
        ref={setHeader}
        data-action-row=""
        data-crowded={crowded || undefined}
        className="group/bar sticky top-0 z-20 flex h-bar-clear shrink-0 items-center gap-buttons border-b bg-background px-edge pt-safe-top"
      >
        <div data-slot="bar-lead" className="flex min-w-0 flex-1 items-center gap-buttons">
          <div data-slot="bar-title" className="flex min-w-0 items-center gap-buttons">
            {back && <BackButton parent={back} />}
            {parent ? <PageBreadcrumb parent={parent} title={title} /> : <h1 className={pageTitle}>{title}</h1>}
          </div>
          {beside && (
            <div data-slot="bar-beside" className="flex shrink-0 items-center">
              {beside}
            </div>
          )}
          {middle && (
            <div data-slot="bar-middle" className="ms-auto hidden min-w-bar-search-min max-w-bar-search flex-1 @bar-search/main:flex @bar-search/main:group-data-[crowded]/bar:hidden">
              {middle}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center">
          <PageStatus />
          {actions.length > 0 && <Actions actions={actions} />}
          {end && <span className={cn("flex shrink-0 gap-buttons", actions.length > 0 && "ms-buttons")}>{end}</span>}
        </div>
      </header>
      {layout.banner}
      {layout.layout === "config" ? (
        <ConfigPage nav={layout.nav}>{children}</ConfigPage>
      ) : layout.layout === "record" ? (
        <RecordColumns panel={layout.panel}>{children}</RecordColumns>
      ) : layout.layout === "dashboard" ? (
        <DashboardFrame onContentWidth={layout.onContentWidth}>{children}</DashboardFrame>
      ) : layout.layout === "fill" ? (
        <WithSidePanel>
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
        </WithSidePanel>
      ) : (
        <div className={cn(collection, "flex-1 md:min-h-0")}>{children}</div>
      )}
    </>
  );
}

function useCrowdedBar(header: HTMLElement | null) {
  const [crowded, setCrowded] = useState(false);
  useLayoutEffect(() => {
    const title = header?.querySelector("h1");
    const middle = header?.querySelector<HTMLElement>("[data-slot=bar-middle]");
    if (!header || !title || !middle) return;
    let roomAt = Number.POSITIVE_INFINITY;
    const update = () => {
      const cut = title.scrollWidth - title.clientWidth;
      if (getComputedStyle(middle).display !== "none" && cut > 0.5) {
        roomAt = header.clientWidth + cut;
        setCrowded(true);
      } else if (header.clientWidth >= roomAt) {
        roomAt = Number.POSITIVE_INFINITY;
        setCrowded(false);
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    observer.observe(title);
    return () => observer.disconnect();
  }, [header]);
  return crowded;
}

function RecordColumns({ panel, children }: { panel?: ReactNode; children: ReactNode }) {
  const beside = panel ? "@record-panel-beside/main:min-h-0 @record-panel-beside/main:overflow-y-auto" : undefined;
  return (
    <div
      className={cn(
        "grid flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] @record-panel-beside/main:grid-cols-[minmax(0,1fr)_var(--spacing-record-panel)] @record-panel-beside/main:grid-rows-1",
        panel && "@record-panel-beside/main:min-h-0",
      )}
    >
      <div {...recordMainScrollerProps} className={cn("relative min-w-0", beside)}>
        <div className="@container/record-main mx-auto flex w-full min-w-0 max-w-record-main flex-col gap-sections px-edge pt-record-phone-y pb-record-phone-bottom md:pt-record-y md:pb-record-bottom">
          {children}
        </div>
      </div>
      {panel && (
        <aside
          {...recordPanelScrollerProps}
          data-slot="record-panel"
          className={cn(
            "relative flex min-w-0 flex-col gap-cards border-t bg-panel-tint px-edge pt-record-panel-y pb-record-phone-bottom md:pb-record-panel-bottom @record-panel-beside/main:border-t-0 @record-panel-beside/main:border-l @record-panel-beside/main:px-record-panel-x",
            beside,
            "@record-panel-beside/main:*:shrink-0",
          )}
        >
          {panel}
        </aside>
      )}
    </div>
  );
}

function DashboardFrame({ onContentWidth, children }: { onContentWidth: (width: number) => void; children: ReactNode }) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [content, setContent] = useState<HTMLElement | null>(null);
  const scrollsPage = useInnerScrollsPage();
  useLayoutEffect(() => {
    if (!frame || !scroller || !content) return;
    const update = () => {
      const scrollbar = Math.max(0, scroller.offsetWidth - scroller.clientWidth);
      const cap = Number.parseFloat(getComputedStyle(content).maxWidth) || Number.POSITIVE_INFINITY;
      onContentWidth(Math.min(frame.clientWidth - scrollbar, cap));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [frame, scroller, content, onContentWidth]);
  return (
    <WithSidePanel frame={setFrame}>
      <div ref={setScroller} {...dashboardScrollerProps} {...scrollsPage} className="relative flex min-w-0 flex-1 flex-col overflow-x-clip outline-none [overflow-anchor:none] md:overflow-y-auto">
        <div ref={setContent} className={cn(collection, "flex-1")}>
          {children}
        </div>
      </div>
    </WithSidePanel>
  );
}

function WithSidePanel({ slot, frame, children }: { slot?: string; frame?: (element: HTMLElement | null) => void; children: ReactNode }) {
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  return (
    <div ref={frame} data-slot={slot} className="flex w-full flex-1 md:min-h-0">
      <SidePanelContext.Provider value={panel}>{children}</SidePanelContext.Provider>
      <div ref={setPanel} data-slot="side-panel-slot" className="relative flex shrink-0 flex-col empty:hidden" />
    </div>
  );
}

const configPane = "flex w-full flex-col gap-sections max-md:px-edge";

function ConfigPage({ nav, children }: { nav: SectionsNav; children: ReactNode }) {
  return (
    <WithSidePanel slot="config-page">
      <div className="@container/config flex min-w-0 flex-1 flex-col">
        <div className="flex flex-1 flex-col md:min-h-0 @rail-beside/config:flex-row">
          <TabPages
            label={nav.label}
            items={nav.items}
            beside={cn(configPane, "-bottom-record-phone-bottom")}
            strip={(segmented, phone) =>
              phone ? (
                <div data-fill-row="" className="sticky top-bar-clear z-10 bg-background px-edge pt-record-phone-y">
                  {segmented}
                </div>
              ) : (
                <PageNav {...nav} className="shrink-0 px-edge @rail-beside/config:w-rail @rail-beside/config:overflow-y-auto @rail-beside/config:px-rail-x @rail-beside/config:py-rail-y" />
              )
            }
            {...configScrollerProps}
            className="flex min-w-0 flex-1 flex-col pt-record-phone-y pb-record-phone-bottom md:m-panel-margin md:min-h-0 md:overflow-y-auto md:rounded-panel md:border md:bg-card md:px-panel-x md:py-panel-y @max-rail-beside/config:md:mt-0 @rail-beside/config:ml-0"
          >
            <div className={cn(configPane, "md:mx-auto md:max-w-panel")}>{children}</div>
          </TabPages>
        </div>
      </div>
    </WithSidePanel>
  );
}

function PageStatus() {
  const saving = useSavingToLeave();
  const failed = useRefreshFailed();
  const online = useOnline();
  return (
    <p role="status" className="flex items-center gap-inline text-caption text-faint not-empty:not-last:me-buttons">
      {saving ? (
        <>
          <LoaderCircleIcon aria-hidden className="size-icon animate-spin" />
          {copy.common.components.pageStatus.saving}
        </>
      ) : (
        failed && (
          <>
            <CloudOffIcon aria-hidden className="size-icon" />
            {online ? copy.common.components.pageStatus.refreshError : copy.common.components.pageStatus.offline}
          </>
        )
      )}
    </p>
  );
}

function BackButton({ parent }: { parent: PageParent }) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return <IconButton label={copy.common.back} icon={ArrowLeftIcon} size="icon" data-edge="start" onClick={() => void backOr(router, canGoBack, { to: parent.to })} />;
}

function PageBreadcrumb({ parent, title }: { parent: PageParent; title: string }) {
  const router = useRouter();
  const left = useLeftAt(parent.to);
  const stepBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!left.previous || !plainClick(event)) return;
    event.preventDefault();
    void backOr(router, true, { to: parent.to });
  };
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-inline text-crumb">
        <BreadcrumbItem className="shrink-0 max-md:hidden">
          <BreadcrumbLink asChild className="rounded-item text-muted-foreground">
            <Link to={parent.to} search={left.search} onClick={stepBack}>
              {parent.label}
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="shrink-0 text-faint max-md:hidden">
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
  const descriptionId = description ? `${anchor}-description` : undefined;
  return (
    <section id={anchor} aria-labelledby={headingId} aria-describedby={descriptionId} className="flex flex-col gap-cards">
      <div className="flex flex-col gap-chips">
        <h2 id={headingId} className="text-section-title">
          {title}
        </h2>
        {description && <SectionDescription id={descriptionId}>{description}</SectionDescription>}
      </div>
      {children}
    </section>
  );
}
