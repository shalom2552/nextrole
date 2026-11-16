import type { SwatchSetting } from "@jobtracker/shared";
import { RadioGroup } from "radix-ui";
import type { CSSProperties } from "react";
import { swatchColor } from "../accent";
import type { ControlProps } from "./types";

export function SwatchControl({ id, definition, value, invalid, describedBy, onChange }: ControlProps<SwatchSetting>) {
  return (
    <RadioGroup.Root
      id={id}
      value={value}
      onValueChange={onChange}
      aria-label={definition.label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      orientation="horizontal"
      className="flex flex-wrap gap-accent-swatches max-md:grid max-md:auto-cols-fr max-md:grid-flow-col max-md:gap-0"
    >
      {definition.swatches.map((swatch) => (
        <RadioGroup.Item
          key={swatch.value}
          value={swatch.value}
          aria-label={swatch.label}
          title={swatch.label}
          data-slot="accent-swatch"
          className="flex size-accent-swatch items-center justify-center rounded-full max-md:h-button-hit max-md:w-auto"
        >
          <span
            data-slot="accent-swatch-dot"
            data-accent=""
            style={{ "--primary": swatchColor(swatch) } as CSSProperties}
            className="size-accent-swatch-dot rounded-full bg-primary"
          />
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
