import { type CSSProperties, memo } from "react";
import type { ShownWidget } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";

interface WidgetCardProps {
  shown: ShownWidget;
  width: number;
}

export const WidgetCard = memo(function WidgetCard({ shown, width }: WidgetCardProps) {
  return (
    <div
      data-slot="dashboard-widget"
      data-widget-id={shown.widget.id}
      tabIndex={-1}
      style={{ "--card-width": width } as CSSProperties}
      className="col-span-(--card-width) grid min-w-0 rounded-card"
    >
      <WidgetFrame shown={shown} />
    </div>
  );
});
