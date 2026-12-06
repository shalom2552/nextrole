import { useEffect, useRef } from "react";
import { canHover } from "@/lib/can-hover";
import { SheetBody } from "../components/picker/PickerSurface";
import { useBelow } from "../hooks/use-below";
import { isPickerOption, type WindowOption } from "./kind";
import { WidgetChoiceList } from "./WidgetChoiceList";

export interface WidgetPickerProps {
  name: string;
  option: WindowOption;
  value: unknown;
  onPick: (value: unknown, made?: boolean) => void;
  onLeave: (to: string) => void;
}

export function WidgetPicker({ name, option, value, onPick, onLeave }: WidgetPickerProps) {
  const touch = useBelow("md");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!touch && canHover()) root.current?.querySelector<HTMLElement>("[data-picker-search]")?.focus();
  }, [touch]);
  return (
    <div ref={root} className="flex h-drawer-height min-h-0 flex-col md:h-auto md:flex-1">
      <SheetBody slot="widget-picker">
        {isPickerOption(option) ? (
          <option.Picker value={value} touch={touch} onPick={onPick} />
        ) : (
          <WidgetChoiceList name={name} option={option} value={value} touch={touch} onPick={onPick} onLeave={onLeave} />
        )}
      </SheetBody>
    </div>
  );
}
