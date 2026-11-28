import type { SelectSetting } from "@nextrole/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { SegmentedControl } from "../../components/SegmentedControl";
import type { ControlProps } from "./types";

export const segmentedMax = 4;

export function SelectControl({ id, definition, value, invalid, describedBy, compact, icons, onChange }: ControlProps<SelectSetting>) {
  if (!compact && definition.options.length <= segmentedMax) {
    return (
      <SegmentedControl
        id={id}
        label={definition.label}
        options={icons ? definition.options.map((option) => ({ ...option, leading: icons[option.value] })) : definition.options}
        value={value}
        invalid={invalid}
        describedBy={describedBy}
        onChange={onChange}
      />
    );
  }
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        className={cn(!compact && "w-input-choice max-md:w-input-number")}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      >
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
