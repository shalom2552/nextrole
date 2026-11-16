import type { SelectSetting } from "@jobtracker/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SegmentedControl } from "../../components/SegmentedControl";
import type { ControlProps } from "./types";

// A few choices show side by side, so the one picked reads at a glance and another is one tap away; more go in a menu.
export const segmentedMax = 4;

export function SelectControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<SelectSetting>) {
  if (definition.options.length <= segmentedMax) {
    return (
      <SegmentedControl
        id={id}
        label={definition.label}
        options={definition.options}
        value={value}
        invalid={invalid}
        describedBy={describedBy}
        onChange={onChange}
      />
    );
  }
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
