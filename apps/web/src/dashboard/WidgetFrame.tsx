import type { Widget } from "@nextrole/shared";
import type { ReactNode } from "react";
import { TitledCard } from "../components/TitledCard";
import { readOptions, type WidgetKind, widgetTitle } from "./kind";
import { WidgetOptionsMenu } from "./WidgetOptionsMenu";

interface WidgetFrameProps {
  widget: Widget;
  kind: WidgetKind;
  editing?: boolean;
  controls?: ReactNode;
}

export function WidgetFrame({ widget, kind, editing = false, controls }: WidgetFrameProps) {
  const options = readOptions(kind, widget.options);
  const title = widgetTitle(kind, options);
  const configurable = Object.keys(kind.options).length > 0;
  const { Body } = kind;

  return (
    <TitledCard
      title={title}
      icon={kind.icon}
      control={
        (controls || configurable) && (
          <div className="flex shrink-0 items-center gap-buttons">
            {controls}
            {configurable && <WidgetOptionsMenu widget={widget} kind={kind} title={title} options={options} />}
          </div>
        )
      }
      flush
    >
      <div inert={editing} className="min-w-0">
        <Body options={options} />
      </div>
    </TitledCard>
  );
}
