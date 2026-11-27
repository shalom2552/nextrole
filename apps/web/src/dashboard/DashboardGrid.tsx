import { type DashboardPreset, shownSpan, type WidgetSpan } from "@nextrole/shared";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { canHover } from "@/lib/can-hover";
import { useMainReaches } from "../hooks/use-main-reaches";
import { DraggableWidgets, Grip, useWidgetDrag } from "./DraggableWidgets";
import { readOptions } from "./kind";
import { type ShownWidget, useWidgetTitle } from "./kinds";
import { type SendEdit, WidgetEditControls } from "./WidgetEditControls";
import { WidgetFrame } from "./WidgetFrame";

export type ColumnsShown = WidgetSpan;

export function columnsAt(preset: DashboardPreset, shown: ColumnsShown): readonly number[] {
  return preset.columns.length <= shown ? preset.columns : Array.from({ length: shown }, () => 1);
}

export const spanAt = (span: WidgetSpan, preset: DashboardPreset, shown: ColumnsShown) => shownSpan(span, { ...preset, columns: columnsAt(preset, shown) });

export function drawnSpans(spans: readonly WidgetSpan[], preset: DashboardPreset, shown: ColumnsShown): WidgetSpan[] {
  const columns = columnsAt(preset, shown).length;
  const drawn: number[] = spans.map((span) => spanAt(span, preset, shown));
  let used = 0;
  drawn.forEach((span, index) => {
    if (used + span > columns) {
      drawn[index - 1] = (drawn[index - 1] as number) + columns - used;
      used = 0;
    }
    used += span;
  });
  return drawn as WidgetSpan[];
}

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

export function DashboardGrid({ preset, widgets, editing, onEdit }: DashboardGridProps) {
  const shown = useColumnsShown();
  const draggable = editing && shown > 1 && canHover();
  const ids = widgets.map(({ widget }) => widget.id);
  const asked = widgets.map(({ widget }) => widget.span);
  const two = drawnSpans(asked, preset, 2);
  const three = drawnSpans(asked, preset, 3);
  const columns = { "--dashboard-two": template(columnsAt(preset, 2)), "--dashboard-three": template(columnsAt(preset, 3)) } as CSSProperties;
  const overlay = (id: string) => {
    const shownWidget = widgets[ids.indexOf(id)];
    if (!shownWidget) return null;
    return <WidgetOverlay shown={shownWidget} />;
  };
  return (
    <DraggableWidgets ids={ids} onEdit={onEdit} overlay={overlay}>
      <div
        data-slot="dashboard-grid"
        style={columns}
        className="grid grid-cols-1 items-start gap-card p-edge @dashboard-two/main:grid-cols-(--dashboard-two) @dashboard-three/main:grid-cols-(--dashboard-three)"
      >
        {widgets.map((shownWidget, index) => (
          <WidgetCell
            key={shownWidget.widget.id}
            shown={shownWidget}
            ids={ids}
            spans={{ two: two[index] as WidgetSpan, three: three[index] as WidgetSpan }}
            editing={editing}
            collapsed={editing && shown === 1}
            draggable={draggable}
            controls={(title) => (
              <WidgetEditControls
                widget={shownWidget.widget}
                title={title}
                span={spanAt(shownWidget.widget.span, preset, shown)}
                columns={columnsAt(preset, shown).length}
                earlier={widgets[index - 1]?.widget.id}
                later={widgets[index + 1]?.widget.id}
                onEdit={onEdit}
              />
            )}
          />
        ))}
      </div>
    </DraggableWidgets>
  );
}

interface WidgetCellProps {
  shown: ShownWidget;
  ids: readonly string[];
  spans: { two: WidgetSpan; three: WidgetSpan };
  editing: boolean;
  collapsed: boolean;
  draggable: boolean;
  controls: (title: string) => ReactNode;
}

const useShownTitle = (shown: ShownWidget) => useWidgetTitle(shown, readOptions(shown.kind, shown.widget.options));

function WidgetOverlay({ shown }: { shown: ShownWidget }) {
  const title = useShownTitle(shown);
  return <WidgetFrame shown={shown} editing grip={<Grip title={title} />} body={false} />;
}

function WidgetCell({ shown, ids, spans, editing, collapsed, draggable, controls }: WidgetCellProps) {
  const { widget } = shown;
  const title = useShownTitle(shown);
  const drag = useWidgetDrag(widget.id, ids, title, draggable);
  return (
    <div
      ref={drag.ref}
      data-slot="dashboard-widget"
      data-widget-id={widget.id}
      data-editing={editing || undefined}
      data-insert={drag.insert}
      tabIndex={-1}
      style={{ "--widget-two": spans.two, "--widget-three": spans.three } as CSSProperties}
      className={cn(
        "relative grid min-w-0 scroll-mt-bar-clear @dashboard-two/main:col-span-(--widget-two) @dashboard-three/main:col-span-(--widget-three) max-md:scroll-mb-tab-bar-clear",
        drag.dragging && "opacity-idle",
      )}
    >
      <WidgetFrame shown={shown} editing={editing} grip={drag.grip} controls={editing && controls(title)} body={!collapsed} />
    </div>
  );
}
