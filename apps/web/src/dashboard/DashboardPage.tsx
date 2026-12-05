import { addCard, copy, type Dashboard, removeCard, type SourceNames, setLayout, setWidth, type Widget, widgetNamedBy } from "@nextrole/shared";
import { useLocation } from "@tanstack/react-router";
import { CheckIcon, LayoutDashboardIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { matchesChord } from "@/lib/chord";
import { focusLost } from "@/lib/focus-lost";
import { layerOpen } from "@/lib/key-target";
import { newId } from "@/lib/new-id";
import { useTakeRequest } from "@/lib/shared-value";
import { ownChords } from "../commands/keys";
import type { BarAction } from "../components/Actions";
import { EmptyState } from "../components/EmptyState";
import { useBackCloses } from "../components/history-layers";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { dashboardScrollerProps } from "../components/page-scroller";
import { useTilesAcross } from "../components/Tiles";
import { useMainReaches } from "../hooks/use-main-reaches";
import { useNoteTitles } from "../notes/api";
import { useViewNames } from "../views/api";
import { useDashboard } from "./api";
import { Board } from "./board/Board";
import type { CardEdit } from "./board/WidgetCard";
import { EditPanel, type LayoutChange } from "./edit/EditPanel";
import { editRequest, takeArrival } from "./edit-mode";
import { shownWidgets, widgetKinds } from "./kinds";
import { useDashboardDraft } from "./use-dashboard-draft";
import { WidgetGallery, type WidgetDraft } from "./WidgetGallery";

const words = copy.dashboard;

export function DashboardPage() {
  const query = useDashboard();
  const draft = useDashboardDraft(query.data);
  const editing = draft.draft !== null;
  const toggleId = useId();
  const entryId = useId();
  const [boardRef, fit] = useTilesAcross("--spacing-dashboard-track", "main");
  const beside = useMainReaches("--container-dashboard-panel");
  const [adding, setAdding] = useState(false);
  const arrived = useLocation({ select: (location) => location.state.editDashboard });
  const { edit, save, change } = draft;
  useLayoutEffect(() => {
    if (query.data && takeArrival(arrived)) edit();
  }, [arrived, query.data, edit]);
  useTakeRequest(editRequest, edit);
  const done = () => void save();
  useBackCloses(editing ? 1 : 0, done);
  useEscapeLeaves(editing, done);
  useFocusOnToggle(editing && !adding, editing, toggleId, entryId);
  const aim = useFocusAfter(draft.draft, toggleId);
  const cardEdit = useMemo<CardEdit>(
    () => ({
      setWidth: (id, width) => change((current) => setWidth(current, id, width)),
      remove: (id) => {
        aim(nextCell(id));
        change((current) => removeCard(current, id));
      },
    }),
    [change, aim],
  );

  const onLayout = (layout: LayoutChange) => change((current) => setLayout(current, layout));

  function add(picked: WidgetDraft) {
    const id = newId();
    aim({ id });
    change((current) => addCard(current, { ...picked, id, home: "main", stack: 0 }));
  }

  const actions: BarAction[] =
    query.data === undefined
      ? []
      : [editing ? { id: toggleId, label: words.edit.done, icon: CheckIcon, primary: true, onClick: done } : { id: toggleId, label: words.edit.editDashboard, icon: PencilIcon, onClick: edit }];

  return (
    <Page title={copy.app.nav.dashboard} layout="collection" actions={actions}>
      <div ref={boardRef} {...dashboardScrollerProps} className="flex flex-col gap-card p-edge outline-none md:min-h-0 md:flex-1 md:overflow-y-auto">
        <Loaded query={query} title={words.loadError} loading={dashboardLoading}>
          {(saved) => {
            const shown = draft.draft ?? saved;
            return (
              <>
              {draft.draft && (
                <EditPanel
                  dashboard={draft.draft}
                  beside={beside}
                  fit={fit}
                  entryId={entryId}
                  onLayout={onLayout}
                  onAdd={() => setAdding(true)}
                  onReset={draft.reset}
                  onDiscard={draft.discard}
                  onSave={done}
                />
              )}
              <DashboardWidgets
                dashboard={shown}
                fit={fit}
                edit={editing ? cardEdit : undefined}
                onAdd={() => {
                  edit();
                  setAdding(true);
                }}
              />
              <WidgetGallery open={adding} onOpenChange={setAdding} widgets={shown.widgets} onAdd={add} />
              </>
            );
          }}
        </Loaded>
      </div>
    </Page>
  );
}

const dashboardLoading = <LoadingBlock size="card" />;

const cellSelector = "[data-slot=dashboard-widget]";

const cellOf = (id: string) => document.querySelector<HTMLElement>(`${cellSelector}[data-widget-id="${id}"]`);

type Aim = { id: string; remove?: true } | "toggle";

function nextCell(id: string): Aim {
  const cells = [...document.querySelectorAll<HTMLElement>(cellSelector)];
  const at = cells.findIndex((cell) => cell.dataset.widgetId === id);
  const next = (cells[at + 1] ?? cells[at - 1])?.dataset.widgetId;
  return next === undefined ? "toggle" : { id: next, remove: true };
}

function useFocusAfter(draft: Dashboard | null, toggleId: string) {
  const aimed = useRef<Aim | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it runs after each draft change, once the aimed card is drawn.
  useLayoutEffect(() => {
    const to = aimed.current;
    aimed.current = null;
    if (to === null) return;
    if (to === "toggle") {
      document.getElementById(toggleId)?.focus();
      return;
    }
    const cell = cellOf(to.id);
    if (!cell) return;
    const target = to.remove ? cell.querySelector<HTMLElement>("[data-edit-control=remove]") : cell;
    target?.focus({ preventScroll: true });
    cell.scrollIntoView({ block: cell.getBoundingClientRect().height > window.innerHeight ? "start" : "nearest" });
  }, [draft, toggleId]);
  return useCallback((to: Aim) => {
    aimed.current = to;
  }, []);
}

function useEscapeLeaves(editing: boolean, leave: () => void) {
  const latest = useRef(leave);
  latest.current = leave;
  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!matchesChord(event, ownChords.stopEditing) || event.defaultPrevented || layerOpen()) return;
      latest.current();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [editing]);
}

function useFocusOnToggle(toPanel: boolean, editing: boolean, toggleId: string, entryId: string) {
  const was = useRef(editing);
  useEffect(() => {
    if (was.current === editing) return;
    was.current = editing;
    if (!editing) {
      if (focusLost()) document.getElementById(toggleId)?.focus();
    } else if (toPanel && !layerOpen()) document.getElementById(entryId)?.focus({ preventScroll: true });
  }, [toPanel, editing, toggleId, entryId]);
}

function useSourceNames(placed: readonly Widget[]): SourceNames | undefined {
  const named = placed.flatMap((widget) => widgetNamedBy(widget) ?? []);
  const views = useViewNames(named.some(({ source }) => source === "views"));
  const notes = useNoteTitles([...new Set(named.flatMap(({ source, id }) => (source === "notes" ? [id] : [])))]);
  return useMemo(() => views && new Map([...views, ...notes]), [views, notes]);
}

interface DashboardWidgetsProps {
  dashboard: Dashboard;
  fit: number;
  edit: CardEdit | undefined;
  onAdd: () => void;
}

function DashboardWidgets({ dashboard, fit, edit, onAdd }: DashboardWidgetsProps) {
  const names = useSourceNames(dashboard.widgets);
  const shown = useMemo(() => new Map(shownWidgets(dashboard.widgets, widgetKinds, names).map((widget) => [widget.widget.id, widget])), [dashboard, names]);
  const drawn = useMemo(() => ({ ...dashboard, widgets: dashboard.widgets.filter((widget) => shown.has(widget.id)) }), [dashboard, shown]);
  if (names === undefined) return dashboardLoading;
  if (shown.size === 0)
    return (
      <EmptyState icon={LayoutDashboardIcon} title={words.empty.title} description={words.empty.description}>
        {!edit && (
          <Button variant="outline" onClick={onAdd}>
            <PlusIcon aria-hidden />
            {words.edit.addWidget}
          </Button>
        )}
      </EmptyState>
    );
  return <Board dashboard={drawn} shown={shown} fit={fit} edit={edit} />;
}
