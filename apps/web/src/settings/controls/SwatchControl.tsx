import type { SwatchSetting } from "@nextrole/shared";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { PickerCommand, PickerList, pickerItem } from "../../components/picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "../../components/picker/PickerSurface";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { ColorDot } from "../../option-lists/OptionBadge";
import { useDocumentTheme } from "../../theme";
import { swatchColor } from "../accent";
import type { ControlProps } from "./types";

export function SwatchControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<SwatchSetting>) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();
  const theme = useDocumentTheme();
  const current = definition.swatches.find((swatch) => swatch.value === value);

  return (
    <PickerSurface
      open={open}
      onOpenChange={setOpen}
      title={definition.label}
      slot="option-picker"
      align="end"
      trigger={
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
      }
    >
      {() => (
        <PickerCommand defaultValue={value}>
          <PickerList label={definition.label} touch={touch}>
            {definition.swatches.map((swatch) => (
              <CommandItem
                key={swatch.value}
                value={swatch.value}
                data-checked={swatch.value === value}
                onSelect={() => {
                  setOpen(false);
                  onChange(swatch.value);
                }}
                className={pickerItem(touch)}
              >
                <ColorDot hex={swatchColor(swatch, theme)} className="size-dot" />
                <span className="min-w-0 truncate">{swatch.label}</span>
              </CommandItem>
            ))}
          </PickerList>
        </PickerCommand>
      )}
    </PickerSurface>
  );
}
