import { type DashboardPreset, shownSpan, type WidgetSpan } from "@nextrole/shared";
import type { CSSProperties } from "react";
import type { ShownWidget } from "./kinds";
import { WidgetFrame } from "./WidgetFrame";

export type ColumnsShown = 1 | 2 | 3;

export function columnsAt(preset: DashboardPreset, shown: ColumnsShown): readonly number[] {
  return preset.columns.length <= shown ? preset.columns : Array.from({ length: shown }, () => 1);
}

export const spanAt = (span: WidgetSpan, preset: DashboardPreset, shown: ColumnsShown) => shownSpan(span, { ...preset, columns: columnsAt(preset, shown) });

const template = (columns: readonly number[]) => columns.map((share) => `minmax(0,${share}fr)`).join(" ");

interface DashboardGridProps {
  preset: DashboardPreset;
  widgets: readonly ShownWidget[];
}

export function DashboardGrid({ preset, widgets }: DashboardGridProps) {
  const columns = { "--dashboard-two": template(columnsAt(preset, 2)), "--dashboard-three": template(columnsAt(preset, 3)) } as CSSProperties;
  return (
    <div
      data-slot="dashboard-grid"
      style={columns}
      className="grid grid-cols-1 gap-card p-edge @dashboard-two/main:grid-cols-(--dashboard-two) @dashboard-three/main:grid-cols-(--dashboard-three)"
    >
      {widgets.map(({ widget, kind }) => (
        <div
          key={widget.id}
          data-slot="dashboard-widget"
          style={{ "--widget-two": spanAt(widget.span, preset, 2), "--widget-three": spanAt(widget.span, preset, 3) } as CSSProperties}
          className="grid min-w-0 @dashboard-two/main:col-span-(--widget-two) @dashboard-three/main:col-span-(--widget-three)"
        >
          <WidgetFrame widget={widget} kind={kind} />
        </div>
      ))}
    </div>
  );
}
