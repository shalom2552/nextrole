import { type ReactNode, useState } from "react";
import { TitledCard } from "../components/TitledCard";
import { useOptionsSave } from "./api";
import { isPickOption, isQueryOption, readOptions, type WidgetBodyProps } from "./kind";
import type { ShownWidget } from "./kinds";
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
  const { widget, kind, title } = shown;
  const options = readOptions(kind, widget.options);
  const useTint = kind.useTint ?? noTint;
  const tint = useTint(options);
  const save = useOptionsSave(widget.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const configurable = kind.Menu !== undefined || Object.values(kind.options).some((option) => isPickOption(option) || isQueryOption(option));
  const parts: WidgetBodyProps = { widgetId: widget.id, title, options, save, openMenu: () => setMenuOpen(configurable) };
  const { Body, Heading, Action } = kind;
  const gear = configurable && <WidgetOptionsMenu shown={shown} parts={parts} open={menuOpen} onOpenChange={setMenuOpen} />;

  return (
    <TitledCard
      title={title}
      icon={kind.icon}
      lead={grip}
      heading={Heading && !editing ? <Heading {...parts} /> : undefined}
      tint={tint}
      control={
        Action && !editing ? (
          <div className="flex shrink-0 items-center gap-chips">
            <Action {...parts} />
            {gear}
          </div>
        ) : (
          gear
        )
      }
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
