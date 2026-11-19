import { copy } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { type Ref, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useBackCloses } from "../components/history-layers";
import { Loaded } from "../components/LoadError";
import { usePalette } from "./api";
import { ColorDot } from "./OptionBadge";

// One row of placeholders, as wide as the colors' grid.
const loadingSwatches = ["a", "b", "c", "d", "e", "f"];

interface PalettePickerProps {
  value: string;
  label: string;
  disabled?: boolean;
  onChange: (colorId: string) => void;
  ref?: Ref<HTMLButtonElement>;
}

export function PalettePicker({ value, label, disabled, onChange, ref }: PalettePickerProps) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const current = palette.data?.find((color) => color.id === value);
  useBackCloses(open ? 1 : 0, () => setOpen(false));

  function choose(colorId: string) {
    // Pressing the picked color again would unpick it; it keeps it instead.
    if (colorId && colorId !== value) onChange(colorId);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button ref={ref} variant="ghost" size="icon-sm" aria-label={label} title={current?.name} disabled={disabled}>
          <ColorDot hex={current?.color} className="size-dot" />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={label} align="start" className="w-auto p-swatch-gap">
        <Loaded
          query={palette}
          title={copy.optionLists.colors.loadError}
          inline
          className="w-relation-picker"
          loading={
            <div role="status" aria-label={copy.common.loadingLabel} className="grid grid-cols-6 gap-swatch-gap">
              {loadingSwatches.map((key) => (
                <Skeleton key={key} className="size-swatch" />
              ))}
            </div>
          }
        >
          {(colors) => (
            // Arrow keys move between colors and Enter or a tap picks one: a radio group with roving focus.
            <ToggleGroup.Root type="single" value={value} onValueChange={choose} aria-label={copy.optionLists.colors.pickerLabel} className="grid grid-cols-6 gap-swatch-gap">
              {colors.map((color) => (
                <ToggleGroup.Item
                  key={color.id}
                  value={color.id}
                  aria-label={color.name}
                  title={color.name}
                  className="relative flex size-swatch items-center justify-center rounded-control hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <ColorDot hex={color.color} className="size-swatch-dot" />
                  {color.id === value && <CheckIcon className="absolute size-swatch-check text-background" />}
                </ToggleGroup.Item>
              ))}
            </ToggleGroup.Root>
          )}
        </Loaded>
      </PopoverContent>
    </Popover>
  );
}
