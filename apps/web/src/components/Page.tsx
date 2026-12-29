import { copy } from "@nextrole/shared";
import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon, CloudOffIcon, LoaderCircleIcon } from "lucide-react";
import { createContext, type MouseEvent, type ReactNode, useContext, useEffect, useId, useLayoutEffect, useState } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { useOnline, useRefreshFailed } from "../api/query-client";
import { cn } from "@/lib/utils";
import { storedValue, storeValue } from "../lib/stored";
import { usePanelBeside } from "../entities/use-panel-beside";
import { useExit } from "../hooks/use-exit";
import { rootFontSize } from "../hooks/use-main-reaches";
import { Actions, type BarAction } from "./Actions";
import { backOr, useLeftAt } from "./history-trail";
import { SectionDescription, WithSidePanel } from "./page-parts";
import { HoverTip } from "./HoverTip";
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
  | { layout: "record"; nav?: never; panel?: ReactNode; banner?: ReactNode; document?: boolean; onContentWidth?: never }
  | { layout: "config"; nav: SectionsNav; panel?: never; banner?: never; onContentWidth?: never };

export interface PageParent {
  to: string;
  label: string;
}

type PageProps = PageLayout & {
  title: string;
  subtitle?: string;
  documentTitle?: readonly string[];
  parent?: PageParent;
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

const recordPanelKey = "nextrole:record-panel";

function useRecordPanelOpen() {
  const [open, setOpen] = useState(() => storedValue(recordPanelKey) !== "closed");
  const [toggled, setToggled] = useState(false);
  const toggle = () => {
    setToggled(true);
    setOpen((previous) => {
      const next = !previous;
      storeValue(recordPanelKey, next ? "open" : "closed");
      return next;
    });
  };
  return [open, toggle, toggled] as const;
}

export function Page({ title, subtitle, documentTitle, parent, actions = [], children, ...layout }: PageProps) {
  const parentLabel = parent?.label;
  const back = parent ?? (layout.layout === "config" ? home : undefined);
  const tab = copy.app.tabTitle(documentTitle ?? [title, parentLabel ?? ""].filter(Boolean));
  const { middle, end } = useContext(PageBarContext);
  const [header, setHeader] = useState<HTMLElement | null>(null);
  const crowded = useCrowdedBar(header);
  const beside = usePanelBeside();
  const [panelOpen, togglePanel, panelToggled] = useRecordPanelOpen();
  const panelId = useId();
  const hasPanel = layout.layout === "record" && Boolean(layout.panel);
  const showToggle = hasPanel && beside;
  const showPanel = hasPanel && (!beside || panelOpen);
  useEffect(() => {
    document.title = tab;
  }, [tab]);
  return (
    <>
      <header
        ref={setHeader}
        data-action-row=""
        data-crowded={crowded || undefined}
        className={cn(
          "group/bar sticky top-0 z-20 flex h-bar-clear shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-buttons border-b bg-background px-edge pt-safe-top",
          middle && "@bar-search-center/main:not-data-[crowded]:grid",
        )}
      >
        <div data-slot="bar-lead" className="flex min-w-0 flex-1 items-center gap-buttons @bar-search-center/main:not-group-data-[crowded]/bar:contents">
          <div data-slot="bar-title" className="flex min-w-0 items-center gap-buttons">
            {back && <BackButton parent={back} />}
            {parent ? <PageBreadcrumb parent={parent} title={title} kept={subtitle !== undefined} /> : <h1 className={cn(pageTitle, subtitle && "shrink-0")}>{title}</h1>}
            {subtitle && (
              <p aria-live="polite" className="min-w-0 truncate text-page-subtitle text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
          {middle && (
            <div
              data-slot="bar-middle"
              className="ms-auto hidden min-w-bar-search-min max-w-bar-search flex-1 @bar-search/main:flex @bar-search/main:group-data-[crowded]/bar:hidden @bar-search-center/main:w-bar-search-wide @bar-search-center/main:max-w-none"
            >
              {middle}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-self-end">
          <PageStatus />
          {actions.length > 0 && <Actions actions={actions} />}
          {end && <span className={cn("flex shrink-0 gap-buttons", actions.length > 0 && "ms-buttons")}>{end}</span>}
        </div>
      </header>
      {layout.banner}
      {layout.layout === "config" ? (
        <ConfigPage nav={layout.nav}>{children}</ConfigPage>
      ) : layout.layout === "record" ? (
        <RecordColumns
          panel={showPanel ? layout.panel : undefined}
          hasPanel={hasPanel}
          panelOpen={panelOpen}
          showToggle={showToggle}
          onTogglePanel={togglePanel}
          panelId={panelId}
          animated={panelToggled && beside}
          document={layout.document}
        >
          {children}
        </RecordColumns>
      ) : layout.layout === "dashboard" ? (
        <DashboardFrame onContentWidth={layout.onContentWidth}>{children}</DashboardFrame>
      ) : layout.layout === "fill" ? (
        <div className="flex w-full min-w-0 flex-1 flex-col md:min-h-0">{children}</div>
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

function RecordColumns({
  panel,
  hasPanel,
  panelOpen,
  showToggle,
  onTogglePanel,
  panelId,
  animated = false,
  document = false,
  children,
}: {
  panel?: ReactNode;
  hasPanel: boolean;
  panelOpen: boolean;
  showToggle: boolean;
  onTogglePanel: () => void;
  panelId: string;
  animated?: boolean;
  document?: boolean;
  children: ReactNode;
}) {
  const exit = useExit(panel ?? null);
  const shownPanel = exit.shown || animated ? exit.value : null;
  const scrollBeside = "@record-panel-beside/main:min-h-0 @record-panel-beside/main:overflow-y-auto";
  const toggleLabel = panelOpen ? copy.common.components.record.hidePanel : copy.common.components.record.showPanel;
  return (
    <div
      data-slot="record-columns"
      data-has-panel={hasPanel ? "" : undefined}
      data-panel-open={exit.shown ? "" : undefined}
      data-animated={animated || undefined}
      className={cn(
        "relative grid flex-1 grid-cols-[minmax(0,1fr)] overflow-x-clip @record-panel-beside/main:min-h-0",
        shownPanel !== null ? "grid-rows-[auto_1fr] @record-panel-beside/main:grid-rows-1" : "grid-rows-[1fr]",
      )}
    >
      <div {...recordMainScrollerProps} className={cn("relative min-w-0 @record-panel-beside/main:col-start-1", scrollBeside)}>
        <div
          className={cn(
            "@container/record-main mx-auto flex w-full min-w-0 flex-col gap-sections px-edge pt-record-phone-y pb-record-phone-bottom md:pt-record-y md:pb-record-bottom",
            hasPanel && "@record-panel-beside/main:pe-record-divider-clear",
            document ? "max-w-note-document" : "max-w-record-main",
          )}
        >
          {children}
        </div>
      </div>
      {showToggle && (
        <div data-slot="record-divider" className="relative z-10 hidden @record-panel-beside/main:col-start-2 @record-panel-beside/main:block">
          <HoverTip tip={toggleLabel} side="left">
            <button
              type="button"
              data-slot="record-panel-toggle"
              aria-label={toggleLabel}
              aria-expanded={panelOpen}
              aria-controls={panelId}
              onClick={onTogglePanel}
              className="flex cursor-pointer items-center justify-center bg-transparent text-faint outline-none select-none"
            >
              <svg aria-hidden viewBox="0 0 14 26" className="overflow-visible">
                <g>
                  <line x1="7" y1="13" x2="7" y2="3" />
                  <line x1="7" y1="13" x2="7" y2="23" />
                </g>
              </svg>
            </button>
          </HoverTip>
        </div>
      )}
      {shownPanel !== null && (
        <aside
          {...exit.props}
          id={panelId}
          {...recordPanelScrollerProps}
          data-slot="record-panel"
          data-animated={animated || undefined}
          className={cn(
            "relative flex min-w-0 flex-col border-t bg-panel-tint @record-panel-beside/main:col-start-3 @record-panel-beside/main:overflow-x-hidden @record-panel-beside/main:border-t-0 @record-panel-beside/main:border-l",
            scrollBeside,
          )}
        >
          <div className="flex min-w-0 flex-col gap-cards px-edge pt-record-panel-y pb-record-phone-bottom md:pb-record-panel-bottom @record-panel-beside/main:w-record-panel @record-panel-beside/main:shrink-0 @record-panel-beside/main:px-record-panel-x">
            {shownPanel}
          </div>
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
    let cachedRem = 0;
    let cap = Number.POSITIVE_INFINITY;
    const update = () => {
      const rem = rootFontSize();
      if (rem !== cachedRem) {
        cachedRem = rem;
        cap = Number.parseFloat(getComputedStyle(content).maxWidth) || Number.POSITIVE_INFINITY;
      }
      const scrollbar = Math.max(0, scroller.offsetWidth - scroller.clientWidth);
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

function PageBreadcrumb({ parent, title, kept }: { parent: PageParent; title: string; kept: boolean }) {
  const router = useRouter();
  const left = useLeftAt(parent.to);
  const stepBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!left.previous || !plainClick(event)) return;
    event.preventDefault();
    void backOr(router, true, { to: parent.to });
  };
  return (
    <Breadcrumb className={kept ? "shrink-0" : "min-w-0"}>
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
        <BreadcrumbItem className={kept ? "shrink-0" : "min-w-0"}>
          <h1 aria-current="page" className={cn(pageTitle, "text-foreground", kept && "shrink-0")}>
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
