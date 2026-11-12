import type { IntegerSetting } from "@jobtracker/shared";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import type { ControlProps } from "./types";

export function IntegerControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<IntegerSetting>) {
  return (
    <InputGroup className="w-input-number">
      <InputGroupInput
        id={id}
        type="number"
        inputMode="numeric"
        min={definition.min}
        max={definition.max}
        step={1}
        value={Number.isNaN(value) ? "" : String(value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value === "" ? Number.NaN : Number(event.target.value))}
      />
      {definition.unit && (
        <InputGroupAddon align="inline-end">
          <InputGroupText>{definition.unit}</InputGroupText>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
