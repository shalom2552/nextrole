import type { ReactNode } from "react";
import { TitledCard } from "../components/TitledCard";
import { useWidgetSave } from "./api";
import { isPickOption, readOptions, type WidgetBodyProps, type WidgetOptionValues } from "./kind";
import { type ShownWidget, useWidgetTitle } from "./kinds";
import { WidgetOptionsMenu } from "./WidgetOptionsMenu";

interface WidgetFrameProps {
  shown: ShownWidget;
  editing?: boolean;
  controls?: ReactNode;
  grip?: ReactNode;
  body?: boolean;
}

const noTint = () => undefined;

export function WidgetFrame({ shown, editing = false, controls, grip, body = true }: WidgetFrameProps) {
  const { widget, kind } = shown;
  const options = readOptions(kind, widget.options);
  const title = useWidgetTitle(shown, options);
  const useTint = kind.useTint ?? noTint;
  const tint = useTint(options);
  const edit = useWidgetSave();
  const save = async (values: Partial<WidgetOptionValues>) => {
    await edit.mutateAsync({ options: { id: widget.id, options: values } });
    return null;
  };
  const parts: WidgetBodyProps = { widgetId: widget.id, title, options, save };
  const configurable = kind.Menu !== undefined || Object.values(kind.options).some(isPickOption);
  const { Body, Heading } = kind;

  return (
    <TitledCard
      title={title}
      icon={kind.icon}
      lead={grip}
      heading={Heading && !editing ? <Heading {...parts} /> : undefined}
      tint={tint}
      control={configurable && <WidgetOptionsMenu shown={shown} parts={parts} />}
      flush
    >
      {(controls || body) && (
        <>
          {controls && (
            <div data-slot="widget-edit-bar" className="flex min-h-card-header flex-wrap items-center gap-buttons border-b px-card last:border-b-0">
              {controls}
            </div>
          )}
          {body && (
            <div inert={editing} data-slot="widget-body" className="min-w-0 overflow-clip rounded-b-card">
              <Body {...parts} />
            </div>
          )}
        </>
      )}
    </TitledCard>
  );
}
