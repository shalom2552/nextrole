import { Link, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon, CloudOffIcon, LoaderCircleIcon } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { appName } from "@/lib/app-name";
import { useOnline, useRefreshFailed } from "../api/query-client";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { IconButton } from "./IconButton";
import { PageNav, type PageNavProps } from "./PageNav";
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
  documentTitle?: string;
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
  useEffect(() => {
    document.title = (documentTitle ? [documentTitle, appName] : [title, parentLabel, appName]).filter(Boolean).join(" - ");
  }, [title, documentTitle, parentLabel]);
  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-20 flex h-bar-clear shrink-0 pt-safe-top items-center gap-buttons border-b bg-background",
          back ? "px-bar-x md:px-page" : "px-page",
        )}
      >
        {back && <BackButton parent={back} />}
        {parent ? <PageBreadcrumb parent={parent} title={title} /> : <h1 className={pageTitle}>{title}</h1>}
        <div className="ml-auto flex shrink-0 items-center">
          <PageStatus />
          {actions.length > 0 && <Actions actions={actions} />}
        </div>
      </header>
      {layout.layout === "config" ? (
        // The page scrolls as a whole, like every other page; the nav sticks under the bar so it stays in reach. The
        // rail sits beside the panel when the main panel has the room, else above it as a row of tabs. The panel
        // stretches to the main panel's height so a short section does not leave it floating.
        <div data-slot="config-page" className="flex w-full flex-1 flex-col @rail-beside/main:flex-row">
          <PageNav
            {...layout.nav}
            className="sticky top-bar-clear z-10 shrink-0 bg-background px-bar-x @rail-beside/main:w-rail @rail-beside/main:self-start @rail-beside/main:px-rail-x @rail-beside/main:py-rail-y"
          />
          <ConfigPanel>{children}</ConfigPanel>
        </div>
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
function RecordColumns({ panel, children }: { panel?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] @record-panel-beside/main:grid-cols-[minmax(0,1fr)_var(--spacing-record-panel)] @record-panel-beside/main:grid-rows-1">
      <div className="mx-auto flex w-full min-w-0 max-w-record-main flex-col gap-sections px-record-phone-x pt-record-phone-y pb-record-phone-bottom md:px-record-x md:pt-record-y md:pb-record-bottom">
        {children}
      </div>
      {panel && (
        <aside
          data-slot="record-panel"
          className="flex min-w-0 flex-col gap-record-panel-gap border-t bg-panel-tint px-record-phone-x pt-record-panel-y pb-record-phone-bottom md:px-record-x md:pb-record-panel-bottom @record-panel-beside/main:border-t-0 @record-panel-beside/main:border-l @record-panel-beside/main:px-record-panel-x"
        >
          {panel}
        </aside>
      )}
    </div>
  );
}

function ConfigPanel({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <div className="m-panel-margin mt-0 flex flex-1 rounded-panel border bg-card @rail-beside/main:mt-panel-margin @rail-beside/main:ml-0">
      <div className="flex min-w-0 flex-1 flex-col px-panel-x py-panel-y">
        <div className="flex w-full max-w-panel flex-col gap-sections">
          <SidePanelContext.Provider value={slot}>{children}</SidePanelContext.Provider>
        </div>
      </div>
      <div ref={setSlot} className="w-side-panel shrink-0 border-l empty:hidden" />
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
          Saving…
        </>
      ) : (
        failed && (
          <>
            <CloudOffIcon aria-hidden className="size-icon" />
            {online ? "Couldn't refresh" : "Offline"}
          </>
        )
      )}
    </p>
  );
}

function BackButton({ parent }: { parent: PageParent }) {
  const router = useRouter();
  const navigate = useNavigate();
  const canGoBack = useCanGoBack();
  return (
    <IconButton label="Back" icon={ArrowLeftIcon} size="icon-sm" onClick={() => (canGoBack ? router.history.back() : navigate({ to: parent.to }))} />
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
        {description && <SectionDescription>{description}</SectionDescription>}
      </div>
      {children}
    </section>
  );
}

// The one line under a section's title (or a list sheet's) that says what the title cannot.
export function SectionDescription({ children }: { children: ReactNode }) {
  return <p className="max-w-prose text-help text-muted-foreground">{children}</p>;
}
