import { copy } from "@nextrole/shared";
import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon, CloudOffIcon, LoaderCircleIcon } from "lucide-react";
import { createContext, type MouseEvent, type ReactNode, useContext, useEffect, useState } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { useOnline, useRefreshFailed } from "../api/query-client";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { backOr, useLeftAt } from "./history-trail";
import { IconButton } from "./IconButton";
import { useBelow } from "../hooks/use-below";
import { PageNav, type PageNavProps } from "./PageNav";
import { SegmentedNav } from "./SegmentedNav";
import { configScrollerProps, recordMainScrollerProps, recordPanelScrollerProps } from "./page-scroller";
import { sectionAnchor } from "./section-anchor";
import { useSavingToLeave } from "./UnsavedChangesGuard";

type PageLayout =
  | { layout: "collection"; nav?: never; panel?: never }
  | { layout: "record"; nav?: never; panel?: ReactNode }
  | { layout: "config"; nav: Omit<PageNavProps, "className">; panel?: never };

export interface PageParent {
  to: string;
  label: string;
}

type PageProps = PageLayout & {
  title: string;
  // The browser tab's words before the app's name, in place of the title and its parent.
  documentTitle?: readonly string[];
  parent?: PageParent;
  actions?: readonly Action[];
  children: ReactNode;
};

const SidePanelContext = createContext<HTMLElement | null>(null);

// Where a config page docks a side panel, beside its sections; null on other pages.
export function useSidePanelSlot(): HTMLElement | null {
  return useContext(SidePanelContext);
}

// From `md` it fills the shell's panel under the bar, so a list there can fill it and scroll its table in its own frame.
const collection = "mx-auto flex w-full max-w-collection flex-col gap-sections md:min-h-0 md:flex-1";
const pageTitle = "min-w-0 truncate text-page-title";

// A config page has no parent list, so its arrow goes back in history, or to the Dashboard when it was opened first.
const home: PageParent = { to: "/", label: "" };

export function Page({ title, documentTitle, parent, actions = [], children, ...layout }: PageProps) {
  const parentLabel = parent?.label;
  const back = parent ?? (layout.layout === "config" ? home : undefined);
  const tab = copy.app.tabTitle(documentTitle ?? [title, parentLabel ?? ""].filter(Boolean));
  useEffect(() => {
    document.title = tab;
  }, [tab]);
  return (
    <>
      <header data-action-row="" className="sticky top-0 z-20 flex h-bar-clear shrink-0 items-center gap-buttons border-b bg-background px-edge pt-safe-top">
        {back && <BackButton parent={back} />}
        {parent ? <PageBreadcrumb parent={parent} title={title} /> : <h1 className={pageTitle}>{title}</h1>}
        <div className="ml-auto flex shrink-0 items-center">
          <PageStatus />
          {actions.length > 0 && <Actions actions={actions} />}
        </div>
      </header>
      {layout.layout === "config" ? (
        <ConfigPage nav={layout.nav}>{children}</ConfigPage>
      ) : layout.layout === "record" ? (
        <RecordColumns panel={layout.panel}>{children}</RecordColumns>
      ) : (
        <div className={collection}>{children}</div>
      )}
    </>
  );
}

// The record's own content in the main column; its fields and related records in a panel, beside it where the main
// panel has the room, else below it. The panel fills to the page's end so its edge and tint run the full height.
// Beside, the page fills the main panel under the bar and each column scrolls on its own, as a config page beside its
// docked sheet does, so the panel stays in place while the main column scrolls (user, 2026-11-19). Below, one page scroll.
// The main column is centered in its room, so a wide window's spare width sits on both sides of it, not in one hole.
function RecordColumns({ panel, children }: { panel?: ReactNode; children: ReactNode }) {
  const beside = panel ? "@record-panel-beside/main:min-h-0 @record-panel-beside/main:overflow-y-auto" : undefined;
  return (
    <div
      className={cn(
        "grid flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] @record-panel-beside/main:grid-cols-[minmax(0,1fr)_var(--spacing-record-panel)] @record-panel-beside/main:grid-rows-1",
        panel && "@record-panel-beside/main:min-h-0",
      )}
    >
      <div {...recordMainScrollerProps} className={cn("min-w-0", beside)}>
        <div className="@container/record-main mx-auto flex w-full min-w-0 max-w-record-main flex-col gap-sections px-edge pt-record-phone-y pb-record-phone-bottom md:pt-record-y md:pb-record-bottom">
          {children}
        </div>
      </div>
      {panel && (
        <aside
          {...recordPanelScrollerProps}
          data-slot="record-panel"
          className={cn(
            "flex min-w-0 flex-col gap-cards border-t bg-panel-tint px-edge pt-record-panel-y pb-record-phone-bottom md:pb-record-panel-bottom @record-panel-beside/main:border-t-0 @record-panel-beside/main:border-l @record-panel-beside/main:px-record-panel-x",
            beside,
            // A section that clips its own overflow would otherwise shrink to fit the scroller instead of scrolling.
            "@record-panel-beside/main:*:shrink-0",
          )}
        >
          {panel}
        </aside>
      )}
    </div>
  );
}

// From `md` the page fills the main panel under the bar and its sections scroll in their own area, so a sheet docked
// beside them (`ResponsiveDialog` `side`) runs the full height from the bar down on the main panel's edge, and the area's
// scrollbar stays beside the sections. The nav sticks to the area's top. The rail sits beside the panel when the area
// has the room, else above it as a row of tabs, so a docked sheet never squeezes the panel between it and the rail.
function ConfigPage({ nav, children }: { nav: Omit<PageNavProps, "className">; children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <div data-slot="config-page" className="flex w-full flex-1 md:min-h-0">
      <div {...configScrollerProps} className="@container/config min-w-0 flex-1 md:overflow-y-auto">
        <div className="flex min-h-full flex-col @rail-beside/config:flex-row">
          <ConfigNav nav={nav} />
          <ConfigPanel>
            <SidePanelContext.Provider value={slot}>{children}</SidePanelContext.Provider>
          </ConfigPanel>
        </div>
      </div>
      <div ref={setSlot} data-slot="side-panel-slot" className="flex w-side-panel shrink-0 flex-col border-l empty:hidden" />
    </div>
  );
}

// On a phone the sections are a segmented row, the look of a list's view tabs, so a section with its own tabs (Fields'
// record types) reads as one kind of tab.
function ConfigNav({ nav }: { nav: Omit<PageNavProps, "className"> }) {
  const phone = useBelow("md");
  if (phone) {
    return (
      <div className="sticky top-bar-clear z-10 bg-background px-edge pt-record-phone-y">
        <SegmentedNav label={nav.label} items={nav.items} />
      </div>
    );
  }
  return (
    <PageNav
      {...nav}
      className="sticky top-0 z-10 shrink-0 bg-background px-edge @rail-beside/config:w-rail @rail-beside/config:px-rail-x @rail-beside/config:self-start @rail-beside/config:py-rail-y"
    />
  );
}

// From `md` the sections sit in a raised panel, their column centered in it; on a phone the panel steps aside and the
// groups sit on the page at its edge, as a phone's settings do. Under a row of tabs the panel starts right below it,
// so the row sits as far from the panel as from the bar.
function ConfigPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 md:m-panel-margin md:rounded-panel md:border md:bg-card @max-rail-beside/config:md:mt-0 @rail-beside/config:ml-0">
      <div className="flex min-w-0 flex-1 flex-col px-edge pt-record-phone-y pb-record-phone-bottom md:px-panel-x md:py-panel-y">
        <div className="flex w-full max-w-panel flex-col gap-sections md:mx-auto">{children}</div>
      </div>
    </div>
  );
}

// The page's quiet status. Leaving waits for a value still being typed to save, which on a slow link takes a moment,
// so the bar says why nothing has moved yet. Data a refetch failed to refresh stays on screen (`loadFailure`), so the
// bar says it may be out of date, until a refetch succeeds: on reconnect, on returning to the app, or on the next visit.
// The live region stays in the page while empty (no display: none), since a screen reader may miss one that appears
// with its text; so its space before the actions comes only with its text.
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
  return (
    <IconButton
      label={copy.common.back}
      icon={ArrowLeftIcon}
      size="icon"
      data-edge="start"
      onClick={() => void backOr(router, canGoBack, { to: parent.to })}
    />
  );
}

// The list opens as the user left it: stepped back to when it is the entry before, so its scroll comes back too.
function PageBreadcrumb({ parent, title }: { parent: PageParent; title: string }) {
  const router = useRouter();
  const left = useLeftAt(parent.to);
  const stepBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!left.previous || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void backOr(router, true, { to: parent.to });
  };
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-inline text-crumb">
        <BreadcrumbItem className="shrink-0">
          <BreadcrumbLink asChild className="rounded-item text-muted-foreground">
            <Link to={parent.to} search={left.search} onClick={stepBack}>
              {parent.label}
            </Link>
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

// The short line under a title: a section's, a group's, a card's or a sheet's. One look for all of them.
export function SectionDescription({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <p id={id} className={cn("max-w-prose text-help text-muted-foreground", className)}>
      {children}
    </p>
  );
}
