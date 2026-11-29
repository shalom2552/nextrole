import { copy } from "@nextrole/shared";
import { type ReactNode, useRef, useState } from "react";
import { UncappedLists } from "../components/picker/PickerMenu";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { useBelow } from "../hooks/use-below";
import { useOptionsSave } from "./api";
import { isPickerOption, isPickOption, isQueryOption, readOptions, savingChanges, type WidgetBodyProps, type WidgetOption, type WidgetPickerOption } from "./kind";
import type { ShownWidget } from "./kinds";
import { widgetText } from "./use-edit-then-focus";
import { WidgetOptionsMenu } from "./WidgetOptionsMenu";

interface WidgetFrameProps {
  shown: ShownWidget;
  editing?: boolean;
  controls?: ReactNode;
  grip?: ReactNode;
  body?: boolean;
}

const noTint = () => undefined;

const noIcon = () => undefined;

interface MenuState {
  open: boolean;
  start?: string;
}

export function WidgetFrame({ shown, editing = false, controls, grip, body = true }: WidgetFrameProps) {
  const { widget, kind, title } = shown;
  const options = readOptions(kind, widget.options);
  const useTint = kind.useTint ?? noTint;
  const tint = useTint(options);
  const useIcon = kind.useIcon ?? noIcon;
  const icon = useIcon(options) ?? kind.icon;
  const save = savingChanges(widget.options, options, useOptionsSave(widget.id, copy.dashboard.editError));
  const [menu, setMenu] = useState<MenuState>({ open: false });
  const [picking, setPicking] = useState<string | null>(null);
  const all: Readonly<Record<string, WidgetOption>> = kind.options;
  const configurable = kind.Menu !== undefined || Object.values(all).some((option) => isPickOption(option) || isQueryOption(option));
  const openMenu = (start?: string) => {
    const option = start === undefined ? undefined : all[start];
    if (option && isPickerOption(option)) setPicking(start ?? null);
    else setMenu({ open: configurable, start });
  };
  const parts: WidgetBodyProps = { widgetId: widget.id, title, options, save, openMenu };
  const { Body, Heading, Action } = kind;
  const gear = configurable && <WidgetOptionsMenu shown={shown} parts={parts} open={menu.open} start={menu.start} onOpenChange={(open) => setMenu({ open })} />;
  const pickers = Object.entries(all).flatMap(([key, option]) => (isPickerOption(option) ? [[key, option] as const] : []));

  return (
    <>
      <TitledCard
        title={title}
        icon={icon}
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
      {pickers.map(([key, option]) => (
        <PickerDialog key={key} widgetId={widget.id} name={key} option={option} value={options[key]} save={save} open={picking === key} onOpenChange={(open) => setPicking(open ? key : null)} />
      ))}
    </>
  );
}

interface PickerDialogProps {
  widgetId: string;
  name: string;
  option: WidgetPickerOption<unknown>;
  value: unknown;
  save: WidgetBodyProps["save"];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function PickerDialog({ widgetId, name, option, value, save, open, onOpenChange }: PickerDialogProps) {
  const touch = useBelow("md");
  const picked = useRef<{ value: unknown; made: boolean } | null>(null);
  const { Picker } = option;

  function afterClose() {
    const pick = picked.current;
    picked.current = null;
    if (!pick) return;
    void save({ [name]: pick.value }).then(() => {
      if (pick.made) setTimeout(() => widgetText(widgetId)?.focus({ preventScroll: true }));
    });
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={option.title} wide afterClose={afterClose}>
      <div className="flex min-h-0 flex-1 flex-col px-dialog-x py-dialog-y">
        <UncappedLists value={touch}>
          <Picker
            value={value}
            touch={touch}
            onPick={(next, made = false) => {
              picked.current = { value: next, made };
              onOpenChange(false);
            }}
          />
        </UncappedLists>
      </div>
    </ResponsiveDialog>
  );
}
