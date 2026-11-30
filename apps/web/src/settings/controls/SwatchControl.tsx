import type { SwatchSetting } from "@nextrole/shared";
import { ChoicePicker } from "../../components/ChoiceField";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { ColorDot } from "../../option-lists/OptionBadge";
import { useDocumentTheme } from "../../theme";
import { swatchColor } from "../accent";
import type { ControlProps } from "./types";

export function SwatchControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<SwatchSetting>) {
  const theme = useDocumentTheme();
  const current = definition.swatches.find((swatch) => swatch.value === value);
  const choices = definition.swatches.map((swatch) => ({
    value: swatch.value,
    label: swatch.label,
    lead: <ColorDot hex={swatchColor(swatch, theme)} className="size-dot" />,
  }));

  return (
    <ChoicePicker
      label={definition.label}
      value={value}
      choices={choices}
      align="end"
      onPick={(next) => {
        if (next !== null) onChange(next);
      }}
      trigger={(open) => (
        <PickerTrigger
          role="combobox"
          id={id}
          aria-label={definition.label}
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          text={current?.label}
          placeholder={definition.label}
          leading={current && <ColorDot hex={swatchColor(current, theme)} className="size-dot" />}
          className="w-auto"
        />
      )}
    />
  );
}
