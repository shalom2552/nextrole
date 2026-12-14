import { addCard, copy, type Dashboard, drawnLayout, drawnOrder, removeCard, type SourceNames, setLayout, setWidgetOptions, setWidth, type Widget, widgetNamedBy } from "@nextrole/shared";
import { useLocation } from "@tanstack/react-router";
import { CheckIcon, LayoutDashboardIcon, PencilIcon, PlusIcon } from "lucide-react";
import { type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { tilesIn } from "../components/Tiles";
import { useMainReaches } from "../hooks/use-main-reaches";
import { useNoteTitles } from "../notes/api";
import { useViewNames } from "../views/api";
import { useDashboard } from "./api";
import { TopBand } from "./band/TopBand";
import { Board } from "./board/Board";
import { type CardFocus, useCardFocus } from "./board/card-focus";
import type { CardEdit } from "./board/WidgetCard";
import type { Carry, Landing } from "./drag/use-board-drag";
import { EditPanel, type LayoutChange } from "./edit/EditPanel";
import { editRequest, takeArrival } from "./edit-mode";
import { shownWidgets, widgetKinds, withKnownWidgets } from "./kinds";
import { useDashboardDraft } from "./use-dashboard-draft";
import { WidgetGallery, type WidgetDraft } from "./WidgetGallery";

const words = copy.dashboard;

export function DashboardPage() {
  const query = useDashboard(withKnownWidgets);
  const draft = useDashboardDraft(query.data);
  const editing = draft.draft !== null;
  const toggleId = useId();
  const entryId = useId();
  const [contentWidth, setContentWidth] = useState(0);
  const [board, setBoard] = useState<HTMLElement | null>(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    if (board) setFit(tilesIn(board, contentWidth, "--spacing-dashboard-track"));
  }, [board, contentWidth]);
  const beside = useMainReaches("--container-dashboard-panel");
  const [adding, setAdding] = useState(false);
  const carry = useRef<Carry | null>(null);
  const arrived = useLocation({ select: (location) => location.state.editDashboard });
  const { edit, save, change } = draft;
  useLayoutEffect(() => {
    if (query.data && takeArrival(arrived)) edit();
  }, [arrived, query.data, edit]);
  const focus = useCardFocus();
  const { holdPlace, placeBack } = focus;
  const enter = useCallback(() => {
    holdPlace();
    edit();
  }, [holdPlace, edit]);
  useTakeRequest(editRequest, enter);
  const done = () => {
    holdPlace();
    void save();
  };
  const placedFor = useRef(editing);
  useLayoutEffect(() => {
    if (placedFor.current === editing) return;
    placedFor.current = editing;
    placeBack();
  }, [editing, placeBack]);
  useLeaveEdit(editing, done, carry);
  useFocusOnToggle(editing && !adding, editing, toggleId, entryId);
  const drawn = useRef({ dashboard: draft.draft, fit });
  useLayoutEffect(() => {
    drawn.current = { dashboard: draft.draft, fit };
  });
  const cardEdit = useMemo<CardEdit>(
    () => ({
      setWidth: (id, width) => change((current) => setWidth(current, id, width)),
      setOptions: (id, options) =>
        change((current) => {
          const set = setWidgetOptions(current, id, { ...options });
          return set.ok ? set.value : current;
        }),
      remove: (id) => {
        const { dashboard, fit } = drawn.current;
        const order = dashboard ? drawnOrder(drawnLayout(dashboard, fit)).map((card) => card.widget.id) : [];
        const next = focus.nextOf(order, id);
        if (next === undefined) document.getElementById(toggleId)?.focus({ preventScroll: true });
        else focus.focusCard({ id: next, control: "remove" });
        change((current) => removeCard(current, id));
      },
      place: (aim, to) => {
        focus.focusCard(aim);
        if (to) change(() => to);
      },
    }),
    [change, focus, toggleId],
  );

  const onLayout = (layout: LayoutChange) => change((current) => setLayout(current, layout));

  function add(picked: WidgetDraft, at?: Landing) {
    const id = at?.id ?? newId();
    focus.focusCard({ id });
    change((current) => addCard(current, { ...picked, id, home: "main", stack: 0 }, at && { place: at.place, fit: drawn.current.fit }));
  }

  const actions: BarAction[] =
    query.data === undefined
      ? []
      : [editing ? { id: toggleId, label: words.edit.done, icon: CheckIcon, primary: true, onClick: done } : { id: toggleId, label: words.edit.editDashboard, icon: PencilIcon, onClick: enter }];

  return (
    <Page title={copy.app.nav.dashboard} layout="dashboard" onContentWidth={setContentWidth} actions={actions}>
      <div ref={setBoard} className="flex flex-col gap-card p-edge md:flex-1">
        <Loaded query={query} title={words.loadError} loading={dashboardLoading}>
          {(saved) => {
            const shown = draft.draft ?? saved;
            return (
              <>
                <EditPanel
                  dashboard={draft.draft}
                  beside={beside}
                  fit={fit}
                  entryId={entryId}
                  dirty={draft.dirty}
                  atDefault={draft.atDefault}
                  onLayout={onLayout}
                  onAdd={() => setAdding(true)}
                  onReset={draft.reset}
                  onDiscard={draft.discard}
                  onSave={done}
                />
                <TopBand band={shown.band} editing={editing} />
                <DashboardWidgets
                  dashboard={shown}
                  fit={fit}
                  register={focus.register}
                  edit={editing ? cardEdit : undefined}
                  carry={carry}
                  onAdd={() => {
                    edit();
                    setAdding(true);
                  }}
                />
                <WidgetGallery open={adding} onOpenChange={setAdding} widgets={shown.widgets} onAdd={add} carry={carry} />
              </>
            );
          }}
        </Loaded>
      </div>
    </Page>
  );
}

const dashboardLoading = <LoadingBlock size="card" />;

function useLeaveEdit(editing: boolean, done: () => void, drag: RefObject<Carry | null>) {
  const latest = useRef(done);
  latest.current = done;
  const leave = useCallback(
    (key?: KeyboardEvent) => {
      if (drag.current?.escape()) key?.preventDefault();
      else if (!key || !layerOpen()) latest.current();
    },
    [drag],
  );
  useBackCloses(editing ? 1 : 0, leave);
  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (matchesChord(event, ownChords.stopEditing) && !event.defaultPrevented) leave(event);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [editing, leave]);
}

function useFocusOnToggle(toPanel: boolean, editing: boolean, toggleId: string, entryId: string) {
  const was = useRef(editing);
  useEffect(() => {
    if (was.current === editing) return;
    was.current = editing;
    if (!editing) {
      if (focusLost()) document.getElementById(toggleId)?.focus({ preventScroll: true });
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
  register: CardFocus["register"];
  edit: CardEdit | undefined;
  carry: RefObject<Carry | null>;
  onAdd: () => void;
}

function DashboardWidgets({ dashboard, fit, register, edit, carry, onAdd }: DashboardWidgetsProps) {
  const names = useSourceNames(dashboard.widgets);
  const shown = useMemo(() => new Map(shownWidgets(dashboard.widgets, widgetKinds, names).map((widget) => [widget.widget.id, widget])), [dashboard, names]);
  if (names === undefined) return dashboardLoading;
  if (shown.size === 0)
    return (
      <EmptyState icon={LayoutDashboardIcon} title={words.empty.title} description={words.empty.description}>
        <Button variant="outline" onClick={onAdd}>
          <PlusIcon aria-hidden />
          {words.edit.addWidget}
        </Button>
      </EmptyState>
    );
  return <Board dashboard={dashboard} shown={shown} fit={fit} register={register} edit={edit} carry={carry} />;
}
