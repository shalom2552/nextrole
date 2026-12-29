import type { WeekdaysSetting } from "@nextrole/shared";
import { WeekdayToggles } from "../../components/WeekdayToggles";
import type { ControlProps } from "./types";

export function WeekdaysControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<WeekdaysSetting>) {
  return (
    <div className="w-full md:min-w-input-days">
      <WeekdayToggles id={id} label={definition.label} value={value} invalid={invalid} describedBy={describedBy} onChange={(days) => onChange(days.toSorted())} />
    </div>
  );
}
