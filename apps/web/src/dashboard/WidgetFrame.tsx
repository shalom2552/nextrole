import type { ReactNode } from "react";
import { TitledCard } from "../components/TitledCard";
import { readOptions } from "./kind";
import { type ShownWidget, shownTitle } from "./kinds";
import { WidgetOptionsMenu } from "./WidgetOptionsMenu";

interface WidgetFrameProps {
  shown: ShownWidget;
  editing?: boolean;
  controls?: ReactNode;
  grip?: ReactNode;
  body?: boolean;
}

export function WidgetFrame({ shown, editing = false, controls, grip, body = true }: WidgetFrameProps) {
  const { widget, kind } = shown;
  const options = readOptions(kind, widget.options);
  const title = shownTitle(shown);
  const configurable = Object.keys(kind.options).length > 0;
  const { Body } = kind;

  return (
    <TitledCard title={title} icon={kind.icon} lead={grip} control={configurable && <WidgetOptionsMenu shown={shown} title={title} options={options} />} flush>
      {(controls || body) && (
        <>
          {controls && (
            <div data-slot="widget-edit-bar" className="flex min-h-card-header flex-wrap items-center gap-buttons border-b px-card last:border-b-0">
              {controls}
            </div>
          )}
          {body && (
            <div inert={editing} data-slot="widget-body" className="min-w-0 overflow-hidden rounded-b-card">
              <Body options={options} />
            </div>
          )}
        </>
      )}
    </TitledCard>
  );
}
