import { copy } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { GripVerticalIcon } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { InCard } from "../components/EmptyState";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { useOptionsSave } from "./api";
import { LandedWidget } from "./landed";
import { isPickOption, isQueryOption, isWindowOption, readOptions, savingChanges, type WidgetBodyProps, type WidgetOption, type WindowOption } from "./kind";
import type { ShownWidget } from "./kinds";
import { WidgetOptionsMenu } from "./WidgetOptionsMenu";
import { WidgetPicker, type WidgetPickerProps } from "./WidgetPicker";

const noTint = () => undefined;

const noIcon = () => undefined;

interface WidgetFrameProps {
  shown: ShownWidget;
  strip?: ReactNode;
}

export function WidgetFrame({ shown, strip }: WidgetFrameProps) {
  const { widget, kind, title } = shown;
  const options = readOptions(kind, widget.options);
  const useTint = kind.useTint ?? noTint;
  const tint = useTint(options);
  const useIcon = kind.useIcon ?? noIcon;
  const icon = useIcon(options) ?? kind.icon;
  const save = savingChanges(widget.options, options, useOptionsSave(widget.id));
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
  const body = useRef<HTMLDivElement>(null);
  const pick = useWindowPick(body, save, widget.options);
  const gear = configurable && <WidgetOptionsMenu shown={shown} parts={parts} pick={pick} open={menu} onOpenChange={setMenu} />;
  const editing = strip !== undefined;
  const pickers = Object.entries(all).flatMap(([key, option]) => (isWindowOption(option) ? [[key, option] as const] : []));

  return (
    <>
      <TitledCard
        title={title}
        icon={editing ? <MoveGrip title={title} /> : icon}
        heading={Heading && !editing ? <Heading {...parts} /> : undefined}
        tint={tint}
        control={
          !editing &&
          (gear || Action) && (
            <div data-slot="widget-header-actions" className="flex shrink-0 items-center">
              {Action && <Action {...parts} />}
              {gear}
            </div>
          )
        }
        flush
        fill
      >
        {editing && (
          <div data-slot="widget-edit-bar" className="@container/strip flex [overflow-anchor:none] min-h-card-header items-center gap-buttons border-b px-card">
            {strip}
          </div>
        )}
        <div ref={body} inert={editing} data-slot="widget-body" className="flex min-w-0 flex-1 flex-col overflow-clip rounded-b-card inert:opacity-inert">
          <LandedWidget.Provider value={widget.id}>
            <InCard.Provider value>
              <Body {...parts} />
            </InCard.Provider>
          </LandedWidget.Provider>
        </div>
      </TitledCard>
      {pickers.map(([key, option]) => (
        <PickerDialog key={key} name={key} option={option} value={options[key]} pick={pick} open={picking === key} onOpenChange={(open) => setPicking(open ? key : null)} />
      ))}
    </>
  );
}

function MoveGrip({ title }: { title: string }) {
  return (
    <button type="button" aria-label={copy.dashboard.edit.named.move(title)} data-edit-control="move" className="flex shrink-0 rounded-chip outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <GripVerticalIcon aria-hidden data-slot="card-icon" className="size-icon text-faint" />
    </button>
  );
}

export interface WindowPick {
  picker: (name: string, close: () => void) => Pick<WidgetPickerProps, "onPick" | "onLeave">;
  afterClose: () => void;
}

interface Picked {
  name: string;
  value: unknown;
  made: boolean;
}

function useWindowPick(body: RefObject<HTMLDivElement | null>, save: WidgetBodyProps["save"], options: Readonly<Record<string, unknown>>): WindowPick {
  const navigate = useNavigate();
  const picked = useRef<Picked | null>(null);
  const made = useRef<Picked | null>(null);
  useEffect(() => {
    if (!made.current || options[made.current.name] !== made.current.value) return;
    made.current = null;
    body.current?.querySelector<HTMLElement>(":is([contenteditable=true], input, textarea)")?.focus({ preventScroll: true });
  }, [body, options]);
  return {
    picker: (name, close) => ({
      onPick: (value, made = false) => {
        picked.current = { name, value, made };
        close();
      },
      onLeave: (to) => {
        close();
        void navigate({ to });
      },
    }),
    afterClose: () => {
      const held = picked.current;
      picked.current = null;
      if (!held) return;
      if (held.made) made.current = held;
      void save({ [held.name]: held.value });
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

export function PickerDialog({ name, option, value, pick, open, onOpenChange }: PickerDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={option.title} wide tall afterClose={pick.afterClose}>
      <WidgetPicker name={name} option={option} value={value} {...pick.picker(name, () => onOpenChange(false))} />
    </ResponsiveDialog>
  );
}
