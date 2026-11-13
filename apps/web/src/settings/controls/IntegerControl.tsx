import type { IntegerSetting } from "@jobtracker/shared";
import { Input } from "@/components/ui/input";
import { nativeInput } from "../../components/native-input";
import type { ControlProps } from "./types";

export function IntegerControl({ id, name, definition, value, invalid, describedBy, onChange }: ControlProps<IntegerSetting>) {
  return (
    <div className="flex items-center gap-icon-label">
      <Input
        id={id}
        name={name}
        className="field-sizing-content min-w-input-digits-min text-right"
        {...nativeInput.integer}
        min={definition.min}
        max={definition.max}
        step={1}
        value={Number.isNaN(value) ? "" : String(value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value === "" ? Number.NaN : Number(event.target.value))}
      />
      {definition.unit && <span className="text-field-label text-faint">{definition.unit}</span>}
    </div>
  );
}
