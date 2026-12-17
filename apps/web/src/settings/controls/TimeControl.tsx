import { formatWallClock, type TimeSetting } from "@nextrole/shared";
import { Input } from "@/components/ui/input";
import { DateBox } from "../../components/DateBox";
import type { ControlProps } from "./types";

export function TimeControl({ id, name, value, invalid, describedBy, onChange }: ControlProps<TimeSetting>) {
  return (
    <DateBox time words={value === "" ? null : formatWallClock(value)}>
      <Input
        id={id}
        name={name}
        type="time"
        className="w-input-date"
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
      />
    </DateBox>
  );
}
