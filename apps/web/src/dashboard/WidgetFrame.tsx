import { copy } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useRef, useState } from "react";
import { InCard } from "../components/EmptyState";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { useOptionsSave } from "./api";
import { LandedWidget } from "./landed";
import { isPickOption, isQueryOption, isWindowOption, readOptions, savingChanges, type WidgetBodyProps, type WidgetOption, type WindowOption } from "./kind";
import type { ShownWidget } from "./kinds";
import { widgetText } from "./use-edit-then-focus";
import { WidgetOptionsMenu } from "./WidgetOptionsMenu";
import { WidgetPicker } from "./WidgetPicker";

interface WidgetFrameProps {
  shown: ShownWidget;
  editing?: boolean;
  controls?: ReactNode;
  grip?: ReactNode;
  body?: boolean;
}

const noTint = () => undefined;

const noIcon = () => undefined;

export function WidgetFrame({ shown, editing = false, controls, grip, body = true }: WidgetFrameProps) {
  const { widget, kind, title } = shown;
  const options = readOptions(kind, widget.options);
  const useTint = kind.useTint ?? noTint;
  const tint = useTint(options);
  const useIcon = kind.useIcon ?? noIcon;
  const icon = useIcon(options) ?? kind.icon;
  const save = savingChanges(widget.options, options, useOptionsSave(widget.id, copy.dashboard.editError));
  const [menu, setMenu] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const all: Readonly<Record<string, WidgetOption>> = kind.options;
  const configurable = kind.Menu !== undefined || Object.values(all).some((option) => isPickOption(option) || isQueryOption(option));
  const openMenu = (start?: string) => {
    const option = start === undefined ? undefined : all[start];
    if (option && isWindowOption(option)) setPicking(start ?? null);
    else setMenu(configurable);
  };
  const parts: WidgetBodyProps = { widgetId: widget.id, title, options, save, openMenu };
  const { Body, Heading, Action } = kind;
  const pick = useWindowPick(widget.id, save);
  const gear = configurable && <WidgetOptionsMenu shown={shown} parts={parts} pick={pick} open={menu} onOpenChange={setMenu} />;
  const pickers = Object.entries(all).flatMap(([key, option]) => (isWindowOption(option) ? [[key, option] as const] : []));

  return (
    <>
      <TitledCard
        title={title}
        icon={icon}
        lead={grip}
        heading={Heading && !editing ? <Heading {...parts} /> : undefined}
        tint={tint}
        control={
          (gear || (Action && !editing)) && (
            <div data-slot="widget-header-actions" className="flex shrink-0 items-center">
              {Action && !editing && <Action {...parts} />}
              {gear}
            </div>
          )
        }
        flush
        fill
      >
        {(controls || body) && (
          <>
            {controls && (
              <div data-slot="widget-edit-bar" className="flex min-h-card-header flex-wrap items-center gap-buttons border-b px-card last:border-b-0">
                {controls}
              </div>
            )}
            {body && (
              <div inert={editing} data-slot="widget-body" className="flex min-w-0 flex-1 flex-col overflow-clip rounded-b-card">
                <LandedWidget.Provider value={widget.id}>
                  <InCard.Provider value>
                    <Body {...parts} />
                  </InCard.Provider>
                </LandedWidget.Provider>
              </div>
            )}
          </>
        )}
      </TitledCard>
      {pickers.map(([key, option]) => (
        <PickerDialog key={key} name={key} option={option} value={options[key]} pick={pick} open={picking === key} onOpenChange={(open) => setPicking(open ? key : null)} />
      ))}
    </>
  );
}

export interface WindowPick {
  hold: (name: string, value: unknown, made?: boolean) => void;
  leave: (to: string) => void;
  afterClose: () => void;
}

function useWindowPick(widgetId: string, save: WidgetBodyProps["save"]): WindowPick {
  const navigate = useNavigate();
  const picked = useRef<{ name: string; value: unknown; made: boolean } | null>(null);
  return {
    hold: (name, value, made = false) => {
      picked.current = { name, value, made };
    },
    leave: (to) => void navigate({ to }),
    afterClose: () => {
      const held = picked.current;
      picked.current = null;
      if (!held) return;
      void save({ [held.name]: held.value }).then(() => {
        if (held.made) setTimeout(() => widgetText(widgetId)?.focus({ preventScroll: true }));
      });
    },
  };
}

interface PickerDialogProps {
  name: string;
  option: WindowOption;
  value: unknown;
  pick: WindowPick;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function PickerDialog({ name, option, value, pick, open, onOpenChange }: PickerDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={option.title} wide tall afterClose={pick.afterClose}>
      <WidgetPicker
        name={name}
        option={option}
        value={value}
        onPick={(next, made) => {
          pick.hold(name, next, made);
          onOpenChange(false);
        }}
        onLeave={(to) => {
          onOpenChange(false);
          pick.leave(to);
        }}
      />
    </ResponsiveDialog>
  );
}
