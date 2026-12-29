import {
  addCard,
  changeToast,
  copy,
  type Dashboard,
  drawnLayout,
  drawnOrder,
  removeCard,
  type Said,
  type SourceNames,
  setLayout,
  setWidgetOptions,
  setWidth,
  type Widget,
  widgetNamedBy,
} from "@nextrole/shared";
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
import { showUndoToast } from "../undo/undo";
import { useDashboard, useSaveDashboard } from "./api";
import { TopBand } from "./band/TopBand";
import { Board } from "./board/Board";
import { type CardAim, type CardFocus, useCardFocus } from "./board/card-focus";
import type { CardActs, CardEdit } from "./board/WidgetCard";
import type { Carry, Landing } from "./drag/use-board-drag";
import { EditPanel, type LayoutChange } from "./edit/EditPanel";
import { editRequest, takeArrival } from "./edit-mode";
import { shownWidgets, widgetKinds, withKnownWidgets } from "./kinds";
import { useDashboardDraft } from "./use-dashboard-draft";
import { WidgetGallery, type WidgetDraft } from "./WidgetGallery";

const words = copy.dashboard;

const removedSaid: Said = { kind: "removed", thing: copy.terms.widget };

const resizedSaid: Said = { kind: "resized", thing: copy.terms.widget };

const restored = (dashboard: Dashboard, widget: Widget, at: number): Dashboard =>
  dashboard.widgets.some((each) => each.id === widget.id) ? dashboard : { ...dashboard, widgets: dashboard.widgets.toSpliced(at, 0, widget) };

export function DashboardPage() {
  const query = useDashboard(withKnownWidgets);
  const draft = useDashboardDraft(query.data);
  const editing = draft.draft !== null;
  const toggleId = useId();
  const entryId = useId();
  const boardRef = useRef<HTMLElement | null>(null);
  const contentWidthRef = useRef(0);
  const [fit, setFit] = useState(1);
  const updateFit = useCallback(() => {
    const board = boardRef.current;
    if (board) setFit(tilesIn(board, contentWidthRef.current, "--spacing-dashboard-track"));
  }, []);
  const onContentWidth = useCallback(
    (width: number) => {
      contentWidthRef.current = width;
      updateFit();
    },
    [updateFit],
  );
  const setBoard = useCallback(
    (node: HTMLElement | null) => {
      boardRef.current = node;
      if (node) updateFit();
    },
    [updateFit],
  );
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
  const drawn = useRef({ dashboard: draft.draft, saved: query.data, fit });
  useLayoutEffect(() => {
    drawn.current = { dashboard: draft.draft, saved: query.data, fit };
  });
  const send = useSaveDashboard();
  const sendLatest = useRef(send);
  sendLatest.current = send;
  const { nextOf, focusCard } = focus;
  const focusAfter = useCallback(
    (dashboard: Dashboard, id: string, control: CardAim["control"]) => {
      const order = drawnOrder(drawnLayout(dashboard, drawn.current.fit)).map((card) => card.widget.id);
      const next = nextOf(order, id);
      if (next === undefined) document.getElementById(toggleId)?.focus({ preventScroll: true });
      else focusCard({ id: next, control });
    },
    [nextOf, focusCard, toggleId],
  );
  const cardEdit = useMemo<CardEdit>(
    () => ({
      setWidth: (id, width) => change((current) => setWidth(current, id, width)),
      setOptions: (id, options) =>
        change((current) => {
          const set = setWidgetOptions(current, id, { ...options });
          return set.ok ? set.value : current;
        }),
      remove: (id) => {
        const { dashboard } = drawn.current;
        if (!dashboard) return;
        const at = dashboard.widgets.findIndex((widget) => widget.id === id);
        const widget = dashboard.widgets[at];
        if (!widget) return;
        focusAfter(dashboard, id, "remove");
        change((current) => removeCard(current, id));
        showUndoToast(changeToast(removedSaid) ?? "", () => change((current) => restored(current, widget, at)), { outsideJournal: true });
      },
      place: (aim, to) => {
        focusCard(aim);
        if (to) change(() => to);
      },
    }),
    [change, focusAfter, focusCard],
  );
  const cardActs = useMemo<CardActs>(
    () => ({
      setWidth: (id, width) => {
        const { saved } = drawn.current;
        if (saved) void sendLatest.current(setWidth(saved, id, width), resizedSaid);
      },
      remove: (id) => {
        const { saved } = drawn.current;
        if (!saved) return;
        focusAfter(saved, id, "options");
        void sendLatest.current(removeCard(saved, id), removedSaid);
      },
    }),
    [focusAfter],
  );

  const onLayout = (layout: LayoutChange) => change((current) => setLayout(current, layout));

  const beforeAdd = useRef<Dashboard | null>(null);

  function add(picked: WidgetDraft, at?: Landing) {
    beforeAdd.current = drawn.current.dashboard;
    const id = at?.id ?? newId();
    focus.focusCard({ id });
    change((current) => addCard(current, { ...picked, id, home: "main", stack: 0 }, at && { place: at.place, fit: drawn.current.fit }));
  }

  function fill(id: string, options: Readonly<Record<string, unknown>>) {
    focus.focusCard({ id });
    cardEdit.setOptions(id, options);
  }

  const takeBack = () => change((current) => beforeAdd.current ?? current);

  const actions: BarAction[] =
    query.data === undefined
      ? []
      : [editing ? { id: toggleId, label: words.edit.done, icon: CheckIcon, primary: true, onClick: done } : { id: toggleId, label: words.edit.editDashboard, icon: PencilIcon, onClick: enter }];

  return (
    <Page title={copy.app.nav.dashboard} layout="dashboard" onContentWidth={onContentWidth} actions={actions}>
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
                  acts={cardActs}
                  edit={editing ? cardEdit : undefined}
                  carry={carry}
                  onAdd={() => {
                    edit();
                    setAdding(true);
                  }}
                />
                <WidgetGallery open={adding} onOpenChange={setAdding} widgets={shown.widgets} onAdd={add} onFill={fill} onTakeBack={takeBack} carry={carry} />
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
  acts: CardActs;
  edit: CardEdit | undefined;
  carry: RefObject<Carry | null>;
  onAdd: () => void;
}

function DashboardWidgets({ dashboard, fit, register, acts, edit, carry, onAdd }: DashboardWidgetsProps) {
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
  return <Board dashboard={dashboard} shown={shown} fit={fit} register={register} acts={acts} edit={edit} carry={carry} />;
}
