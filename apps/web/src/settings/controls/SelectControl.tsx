import type { SelectSetting } from "@nextrole/shared";
import { ChoicePicker } from "../../components/ChoiceField";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { SegmentedControl } from "../../components/SegmentedControl";
import { useBelow } from "../../hooks/use-below";
import type { ControlProps } from "./types";

export const segmentedMax = 4;

export function SelectControl({ id, definition, value, invalid, describedBy, compact, icons, onChange }: ControlProps<SelectSetting>) {
  const phone = useBelow("md");
  if (!compact && definition.options.length <= segmentedMax) {
    const leading = phone ? undefined : icons;
    return (
      <SegmentedControl
        id={id}
        label={definition.label}
        options={leading ? definition.options.map((option) => ({ ...option, leading: leading[option.value] })) : definition.options}
        value={value}
        invalid={invalid}
        describedBy={describedBy}
        onChange={onChange}
      />
    );
  }
  return (
    <ChoicePicker
      label={definition.label}
      value={value}
      choices={definition.options}
      onPick={(next) => {
        if (next !== null && next !== value) onChange(next);
      }}
      trigger={(open) => (
        <PickerTrigger
          role="combobox"
          id={id}
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          text={definition.options.find((option) => option.value === value)?.label}
          placeholder={definition.label}
          className={compact ? undefined : "w-input-choice max-md:w-input-number"}
        />
      )}
    />
  );
}
