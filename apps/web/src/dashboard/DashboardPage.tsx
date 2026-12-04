import { copy, type Dashboard, presetOf, type SourceNames, type Widget, widgetNamedBy } from "@nextrole/shared";
import { CheckIcon, LayoutDashboardIcon, PencilIcon, PlusIcon, RotateCcwIcon } from "lucide-react";
import { useLocation } from "@tanstack/react-router";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { matchesChord } from "@/lib/chord";
import { layerOpen } from "@/lib/key-target";
import { useTakeRequest } from "@/lib/shared-value";
import { ownChords } from "../commands/keys";
import type { Action, BarAction } from "../components/Actions";
import { EmptyState } from "../components/EmptyState";
import { useBackCloses } from "../components/history-layers";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { useDashboard, useDashboardEdit, useResetDashboard } from "./api";
import { DashboardGrid, useColumnsShown } from "./DashboardGrid";
import { editRequest, takeArrival } from "./edit-mode";
import { useNoteTitles } from "../notes/api";
import { useViewNames } from "../views/api";
import { opensOnAdd, shownWidgets, widgetKinds } from "./kinds";
import { PresetMenu } from "./PresetMenu";
import { useEditThenFocus } from "./use-edit-then-focus";
import { WidgetGallery } from "./WidgetGallery";

const words = copy.dashboard;

export function DashboardPage() {
  const query = useDashboard();
  const [editing, setEditing] = useState(false);
  const arrived = useLocation({ select: (location) => location.state.editDashboard });
  useLayoutEffect(() => {
    if (takeArrival(arrived)) setEditing(true);
  }, [arrived]);
  useTakeRequest(editRequest, () => setEditing(true));
  const [adding, setAdding] = useState(false);
  const toggleId = useId();
  useBackCloses(editing ? 1 : 0, () => setEditing(false));
  useEscapeLeaves(editing, () => setEditing(false));
  useFocusOnToggle(editing, toggleId);

  const layout = useLayoutActions(query.data, toggleId);

  const actions: BarAction[] =
    query.data === undefined
      ? []
      : editing
        ? [
            { label: words.edit.addWidget, icon: PlusIcon, onClick: () => setAdding(true) },
            ...layout.preset,
            { id: toggleId, label: words.edit.done, icon: CheckIcon, primary: true, onClick: () => setEditing(false) },
            layout.reset,
          ]
        : [{ id: toggleId, label: words.edit.editDashboard, icon: PencilIcon, onClick: () => setEditing(true) }];

  return (
    <Page title={copy.app.nav.dashboard} layout="collection" actions={actions}>
      <Loaded query={query} title={words.loadError} loading={dashboardLoading}>
        {(dashboard) => <DashboardWidgets dashboard={dashboard} editing={editing} toggleId={toggleId} adding={adding} onAdding={setAdding} onLeave={() => setEditing(false)} />}
      </Loaded>
    </Page>
  );
}

const dashboardLoading = <LoadingBlock size="card" className="m-edge" />;

function useLayoutActions(dashboard: Dashboard | undefined, toggleId: string) {
  const columns = useColumnsShown();
  const edit = useDashboardEdit();
  const reset = useResetDashboard();
  const preset: BarAction[] = dashboard && columns > 1 ? [{ key: "preset", control: <PresetMenu preset={dashboard.preset} shown={columns} onPick={(key) => edit.mutate({ preset: key })} /> }] : [];
  const resetAction: Action = {
    label: words.edit.resetLayout,
    icon: RotateCcwIcon,
    inMenu: true,
    unavailable: dashboard?.custom ? undefined : words.edit.resetUnavailable,
    afterClose: () => {
      document.getElementById(toggleId)?.focus();
      reset.mutate();
    },
  };
  return { preset, reset: resetAction };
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

function useFocusOnToggle(editing: boolean, toggleId: string) {
  const was = useRef(editing);
  useEffect(() => {
    if (was.current === editing) return;
    was.current = editing;
    document.getElementById(toggleId)?.focus();
  }, [editing, toggleId]);
}

interface DashboardWidgetsProps {
  dashboard: Dashboard;
  editing: boolean;
  toggleId: string;
  adding: boolean;
  onAdding: (adding: boolean) => void;
  onLeave: () => void;
}

function useSourceNames(placed: readonly Widget[]): SourceNames | undefined {
  const named = placed.flatMap((widget) => widgetNamedBy(widget) ?? []);
  const views = useViewNames(named.some(({ source }) => source === "views"));
  const notes = useNoteTitles([...new Set(named.flatMap(({ source, id }) => (source === "notes" ? [id] : [])))]);
  return useMemo(() => views && new Map([...views, ...notes]), [views, notes]);
}

function DashboardWidgets({ dashboard, editing, toggleId, adding, onAdding, onLeave }: DashboardWidgetsProps) {
  const names = useSourceNames(dashboard.widgets);
  const widgets = useMemo(() => shownWidgets(dashboard.widgets, widgetKinds, names), [dashboard.widgets, names]);
  const ids = widgets.map(({ widget }) => widget.id);
  const send = useEditThenFocus(ids, toggleId);
  const gallery = (
    <WidgetGallery
      open={adding}
      onOpenChange={onAdding}
      widgets={dashboard.widgets}
      onAdd={(draft) => {
        if (opensOnAdd(draft.kind)) onLeave();
        send({ add: draft });
      }}
    />
  );
  return (
    <>
      {names === undefined ? (
        dashboardLoading
      ) : widgets.length === 0 ? (
        <EmptyState icon={LayoutDashboardIcon} title={words.empty.title} description={words.empty.description}>
          {!editing && (
            <Button variant="outline" onClick={() => onAdding(true)}>
              <PlusIcon />
              {words.edit.addWidget}
            </Button>
          )}
        </EmptyState>
      ) : (
        <DashboardGrid preset={presetOf(dashboard.preset)} widgets={widgets} editing={editing} onEdit={send} />
      )}
      {gallery}
    </>
  );
}
