import type { TimeSetting } from "@nextrole/shared";
import { Input } from "@/components/ui/input";
import { DateBox } from "../../components/DateBox";
import type { ControlProps } from "./types";

export function TimeControl({ id, name, value, invalid, describedBy, onChange }: ControlProps<TimeSetting>) {
  return (
    <DateBox time className="w-input-date max-md:w-input-number">
      <Input id={id} name={name} type="time" value={value} aria-invalid={invalid || undefined} aria-describedby={describedBy} onChange={(event) => onChange(event.target.value)} />
    </DateBox>
  );
}
