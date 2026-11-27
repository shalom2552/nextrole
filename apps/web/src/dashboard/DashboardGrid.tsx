import { type DashboardPreset, shownSpan, type WidgetSpan } from "@nextrole/shared";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { canHover } from "@/lib/can-hover";
import { useMainReaches } from "../hooks/use-main-reaches";
import { DraggableWidgets, Grip, useWidgetDrag } from "./DraggableWidgets";
import { type ShownWidget, shownTitle } from "./kinds";
import { type SendEdit, WidgetEditControls } from "./WidgetEditControls";
import { WidgetFrame } from "./WidgetFrame";

export type ColumnsShown = WidgetSpan;

export function columnsAt(preset: DashboardPreset, shown: ColumnsShown): readonly number[] {
  return preset.columns.length <= shown ? preset.columns : Array.from({ length: shown }, () => 1);
}

export const spanAt = (span: WidgetSpan, preset: DashboardPreset, shown: ColumnsShown) => shownSpan(span, { ...preset, columns: columnsAt(preset, shown) });

const template = (columns: readonly number[]) => columns.map((share) => `minmax(0,${share}fr)`).join(" ");

export function useColumnsShown(): ColumnsShown {
  const two = useMainReaches("--container-dashboard-two");
  const three = useMainReaches("--container-dashboard-three");
  return three ? 3 : two ? 2 : 1;
}

interface DashboardGridProps {
  preset: DashboardPreset;
  widgets: readonly ShownWidget[];
  editing: boolean;
  onEdit: SendEdit;
}

const editsNothing: SendEdit = () => {};

export function DashboardGrid({ preset, widgets, editing, onEdit }: DashboardGridProps) {
  const shown = useColumnsShown();
  const draggable = editing && shown > 1 && canHover();
  const ids = widgets.map(({ widget }) => widget.id);
  const columns = { "--dashboard-two": template(columnsAt(preset, 2)), "--dashboard-three": template(columnsAt(preset, 3)) } as CSSProperties;
  const controls = (index: number, send: SendEdit) => {
    const { widget } = widgets[index] as ShownWidget;
    return (
      <WidgetEditControls
        widget={widget}
        span={spanAt(widget.span, preset, shown)}
        columns={columnsAt(preset, shown).length}
        earlier={widgets[index - 1]?.widget.id}
        later={widgets[index + 1]?.widget.id}
        onEdit={send}
      />
    );
  };
  const overlay = (id: string) => {
    const index = ids.indexOf(id);
    const shownWidget = widgets[index];
    if (!shownWidget) return null;
    return <WidgetFrame shown={shownWidget} editing grip={<Grip title={shownTitle(shownWidget)} />} controls={controls(index, editsNothing)} />;
  };
  return (
    <DraggableWidgets ids={ids} onEdit={onEdit} overlay={overlay}>
      <div
        data-slot="dashboard-grid"
        style={columns}
        className="grid grid-cols-1 gap-card p-edge @dashboard-two/main:grid-cols-(--dashboard-two) @dashboard-three/main:grid-cols-(--dashboard-three)"
      >
        {widgets.map((shownWidget, index) => (
          <WidgetCell
            key={shownWidget.widget.id}
            shown={shownWidget}
            ids={ids}
            preset={preset}
            editing={editing}
            draggable={draggable}
            controls={controls(index, onEdit)}
          />
        ))}
      </div>
    </DraggableWidgets>
  );
}

interface WidgetCellProps {
  shown: ShownWidget;
  ids: readonly string[];
  preset: DashboardPreset;
  editing: boolean;
  draggable: boolean;
  controls: ReactNode;
}

function WidgetCell({ shown, ids, preset, editing, draggable, controls }: WidgetCellProps) {
  const { widget } = shown;
  const drag = useWidgetDrag(widget.id, ids, shownTitle(shown), draggable);
  return (
    <div
      ref={drag.ref}
      data-slot="dashboard-widget"
      data-widget-id={widget.id}
      data-editing={editing || undefined}
      data-insert={drag.insert}
      tabIndex={-1}
      style={{ "--widget-two": spanAt(widget.span, preset, 2), "--widget-three": spanAt(widget.span, preset, 3) } as CSSProperties}
      className={cn(
        "relative grid min-w-0 scroll-mt-bar-clear @dashboard-two/main:col-span-(--widget-two) @dashboard-three/main:col-span-(--widget-three) max-md:scroll-mb-tab-bar-clear",
        drag.dragging && "opacity-idle",
      )}
    >
      <WidgetFrame shown={shown} editing={editing} grip={drag.grip} controls={editing && controls} />
    </div>
  );
}
