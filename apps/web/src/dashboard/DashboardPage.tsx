import { copy, type Dashboard, type DashboardEdit, presetOf } from "@nextrole/shared";
import { CheckIcon, Columns3Icon, LayoutDashboardIcon, PencilIcon, PlusIcon, RotateCcwIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Action } from "../components/Actions";
import { EmptyState } from "../components/EmptyState";
import { useBackCloses } from "../components/history-layers";
import { Loaded } from "../components/LoadError";
import { Page } from "../components/Page";
import { useDashboard, useDashboardEdit, useResetDashboard } from "./api";
import { DashboardGrid, useColumnsShown } from "./DashboardGrid";
import { shownWidgets } from "./kinds";
import { PresetMenu } from "./PresetMenu";
import type { EditControl } from "./WidgetEditControls";
import { WidgetGallery } from "./WidgetGallery";

const words = copy.dashboard;

export function DashboardPage() {
  const query = useDashboard();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const toggleId = useId();
  useBackCloses(editing ? 1 : 0, () => setEditing(false));
  useFocusOnToggle(editing, toggleId);

  const layout = useLayoutActions(query.data, toggleId);

  const actions: Action[] =
    query.data === undefined
      ? []
      : editing
        ? [
            { label: words.edit.addWidget, icon: PlusIcon, onClick: () => setAdding(true) },
            ...layout.preset,
            { id: toggleId, label: words.edit.done, icon: CheckIcon, primary: true, onClick: () => setEditing(false) },
            layout.reset,
          ]
        : [{ id: toggleId, label: words.edit.customizeDashboard, icon: PencilIcon, onClick: () => setEditing(true) }];

  return (
    <Page title={copy.app.nav.dashboard} layout="collection" actions={actions}>
      <Loaded query={query} title={words.loadError} loading={<Skeleton role="status" aria-label={copy.common.loadingLabel} className="m-edge h-loading-card" />}>
        {(dashboard) => <DashboardWidgets dashboard={dashboard} editing={editing} toggleId={toggleId} adding={adding} onAdding={setAdding} />}
      </Loaded>
    </Page>
  );
}

function useLayoutActions(dashboard: Dashboard | undefined, toggleId: string) {
  const columns = useColumnsShown();
  const edit = useDashboardEdit();
  const reset = useResetDashboard();
  const preset: Action[] =
    dashboard && columns > 1
      ? [{ label: words.edit.layout, icon: Columns3Icon, control: <PresetMenu preset={dashboard.preset} onPick={(key) => edit.mutate({ preset: key })} /> }]
      : [];
  const resetAction: Action = {
    label: words.edit.resetLayout,
    icon: RotateCcwIcon,
    inMenu: true,
    unavailable: dashboard?.custom ? undefined : words.edit.resetUnavailable,
    onClick: () => {},
    afterClose: () => {
      document.getElementById(toggleId)?.focus();
      reset.mutate();
    },
  };
  return { preset, reset: resetAction };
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
}

function DashboardWidgets({ dashboard, editing, toggleId, adding, onAdding }: DashboardWidgetsProps) {
  const widgets = shownWidgets(dashboard.widgets);
  const ids = widgets.map(({ widget }) => widget.id);
  const send = useEditThenFocus(ids, toggleId);
  const gallery = <WidgetGallery open={adding} onOpenChange={onAdding} widgets={dashboard.widgets} onAdd={(draft) => send({ add: draft })} />;
  return (
    <>
      {widgets.length === 0 ? (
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

type Pending = { from: string } & ({ moved: string; control: EditControl } | { removedAt: number } | { added: true });

const cellOf = (id: string) => document.querySelector<HTMLElement>(`[data-slot=dashboard-widget][data-widget-id="${id}"]`);
const controlIn = (cell: HTMLElement | undefined | null, control: EditControl) => cell?.querySelector<HTMLElement>(`[data-edit-control=${control}]`);
const focusLost = () => document.activeElement === null || document.activeElement === document.body;

function reveal(cell: HTMLElement) {
  const tall = cell.getBoundingClientRect().height > window.innerHeight;
  cell.scrollIntoView({ block: tall ? "start" : "nearest" });
}

function useEditThenFocus(ids: readonly string[], toggleId: string) {
  const edit = useDashboardEdit();
  const pending = useRef<Pending | null>(null);
  const order = ids.join(" ");

  useLayoutEffect(() => {
    const after = pending.current;
    if (!after || after.from === order) return;
    pending.current = null;
    if ("added" in after) {
      const before = new Set(after.from.split(" "));
      const cell = cellOf(order.split(" ").findLast((id) => !before.has(id)) ?? "");
      if (!cell) return;
      cell.focus({ preventScroll: true });
      reveal(cell);
      return;
    }
    if ("moved" in after) {
      const cell = cellOf(after.moved);
      if (!cell || !(focusLost() || cell.contains(document.activeElement))) return;
      controlIn(cell, after.control)?.focus({ preventScroll: true });
      reveal(cell);
      return;
    }
    if (!focusLost()) return;
    const cells = [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-widget]")];
    (controlIn(cells[Math.min(after.removedAt, cells.length - 1)], "remove") ?? document.getElementById(toggleId))?.focus();
  }, [order, toggleId]);

  return (change: DashboardEdit, control?: EditControl) => {
    const after: Pending | null =
      "add" in change
        ? { from: order, added: true }
        : "remove" in change
          ? { from: order, removedAt: ids.indexOf(change.remove) }
          : "move" in change && control
            ? { from: order, moved: change.move.id, control }
            : null;
    pending.current = after;
    edit.mutateAsync(change).catch(() => {
      if (pending.current === after) pending.current = null;
    });
  };
}
