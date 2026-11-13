import type { SwatchSetting } from "@jobtracker/shared";
import { RadioGroup } from "radix-ui";
import type { CSSProperties } from "react";
import { documentTheme } from "../../theme";
import type { ControlProps } from "./types";

export function SwatchControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<SwatchSetting>) {
  const theme = documentTheme();
  return (
    <RadioGroup.Root
      id={id}
      value={value}
      onValueChange={onChange}
      aria-label={definition.label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      orientation="horizontal"
      className="flex flex-wrap gap-accent-swatches"
    >
      {definition.swatches.map((swatch) => (
        <RadioGroup.Item
          key={swatch.value}
          value={swatch.value}
          aria-label={swatch.label}
          title={swatch.label}
          data-slot="accent-swatch"
          className="flex size-accent-swatch items-center justify-center rounded-full max-md:size-button-touch"
        >
          <span
            data-slot="accent-swatch-dot"
            data-accent=""
            style={{ "--primary": swatch.color[theme] ?? swatch.color.dark } as CSSProperties}
            className="size-accent-swatch-dot rounded-full bg-primary"
          />
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
