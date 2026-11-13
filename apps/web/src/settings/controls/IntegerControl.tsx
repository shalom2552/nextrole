import type { IntegerSetting } from "@jobtracker/shared";
import { LineInput } from "../../components/LineInput";
import { nativeInput } from "../../components/native-input";
import type { ControlProps } from "./types";

export function IntegerControl({ id, name, definition, value, invalid, describedBy, onChange }: ControlProps<IntegerSetting>) {
  return (
    <div className="flex items-center gap-icon-label">
      <LineInput
        id={id}
        name={name}
        className="field-sizing-content min-w-input-digits-min text-right"
        {...nativeInput.integer}
        value={Number.isNaN(value) ? "" : String(value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value === "" ? Number.NaN : Number(event.target.value))}
      />
      {definition.unit && <span className="text-field-label text-faint">{definition.unit}</span>}
    </div>
  );
}
