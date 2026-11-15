import type { SelectSetting } from "@jobtracker/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ControlProps } from "./types";

export function SelectControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<SelectSetting>) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-input-choice max-md:w-input-number" aria-invalid={invalid || undefined} aria-describedby={describedBy}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {definition.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
