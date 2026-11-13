import type { SwatchSetting } from "@jobtracker/shared";
import { CheckIcon } from "lucide-react";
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
      className="flex flex-wrap justify-end gap-swatch-gap"
    >
      {definition.swatches.map((swatch) => (
        <RadioGroup.Item
          key={swatch.value}
          value={swatch.value}
          aria-label={swatch.label}
          title={swatch.label}
          data-accent=""
          style={{ "--primary": swatch.color[theme] ?? swatch.color.dark } as CSSProperties}
          className="flex size-swatch items-center justify-center rounded-full max-md:size-button-touch"
        >
          <span className="flex size-swatch-dot items-center justify-center rounded-full bg-primary text-primary-foreground">
            <RadioGroup.Indicator asChild>
              <CheckIcon className="size-swatch-check" />
            </RadioGroup.Indicator>
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
