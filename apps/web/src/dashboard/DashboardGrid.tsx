import { type DashboardPreset, shownSpan, type WidgetSpan } from "@nextrole/shared";
import type { CSSProperties } from "react";
import { useMainReaches } from "../hooks/use-main-reaches";
import type { ShownWidget } from "./kinds";
import { type SendEdit, WidgetEditControls } from "./WidgetEditControls";
import { WidgetFrame } from "./WidgetFrame";

export type ColumnsShown = 1 | 2 | 3;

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

export function DashboardGrid({ preset, widgets, editing, onEdit }: DashboardGridProps) {
  const shown = useColumnsShown();
  const columns = { "--dashboard-two": template(columnsAt(preset, 2)), "--dashboard-three": template(columnsAt(preset, 3)) } as CSSProperties;
  return (
    <div
      data-slot="dashboard-grid"
      style={columns}
      className="grid grid-cols-1 gap-card p-edge @dashboard-two/main:grid-cols-(--dashboard-two) @dashboard-three/main:grid-cols-(--dashboard-three)"
    >
      {widgets.map(({ widget, kind }, index) => (
        <div
          key={widget.id}
          data-slot="dashboard-widget"
          data-widget-id={widget.id}
          data-editing={editing || undefined}
          tabIndex={-1}
          style={{ "--widget-two": spanAt(widget.span, preset, 2), "--widget-three": spanAt(widget.span, preset, 3) } as CSSProperties}
          className="grid min-w-0 scroll-mt-bar-clear @dashboard-two/main:col-span-(--widget-two) @dashboard-three/main:col-span-(--widget-three) max-md:scroll-mb-tab-bar-clear"
        >
          <WidgetFrame
            widget={widget}
            kind={kind}
            editing={editing}
            controls={
              editing && (
                <WidgetEditControls
                  widget={widget}
                  span={spanAt(widget.span, preset, shown)}
                  columns={columnsAt(preset, shown).length}
                  earlier={widgets[index - 1]?.widget.id}
                  later={widgets[index + 1]?.widget.id}
                  onEdit={onEdit}
                />
              )
            }
          />
        </div>
      ))}
    </div>
  );
}
