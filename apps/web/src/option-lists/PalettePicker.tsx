import { copy } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { type Ref, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useBackCloses } from "../components/history-layers";
import { Loaded } from "../components/LoadError";
import { usePalette } from "./api";
import { ColorDot } from "./OptionBadge";

const loadingSwatches = ["a", "b", "c", "d", "e", "f"];

export const noColor = "none";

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
        <PaletteSwatches value={value} onChange={choose} />
      </PopoverContent>
    </Popover>
  );
}

interface PaletteSwatchesProps {
  value: string;
  onChange: (colorId: string) => void;
  none?: string;
  touch?: boolean;
}

function focusIfSurfaceHas(root: HTMLDivElement | null) {
  const surface = document.activeElement;
  if (!root || !(surface instanceof HTMLElement) || surface === root || !surface.contains(root)) return;
  (root.querySelector<HTMLElement>('[data-state="on"]') ?? root.querySelector<HTMLElement>("button"))?.focus();
}

export function PaletteSwatches({ value, onChange, none, touch = false }: PaletteSwatchesProps) {
  const palette = usePalette();
  const swatch = cn(
    "relative flex items-center justify-center rounded-control hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    touch ? "size-button-hit" : "size-swatch",
  );
  return (
    <Loaded
      query={palette}
      title={copy.optionLists.colors.loadError}
      inline
      className="w-relation-picker"
      loading={
        <div role="status" aria-label={copy.common.loadingLabel} className="grid grid-cols-6 gap-swatch-gap">
          {loadingSwatches.map((key) => (
            <Skeleton key={key} className={touch ? "size-button-hit" : "size-swatch"} />
          ))}
        </div>
      }
    >
      {(colors) => (
        <ToggleGroup.Root ref={focusIfSurfaceHas} type="single" value={value} onValueChange={(next) => onChange(next || value)} aria-label={copy.optionLists.colors.pickerLabel} className="grid w-fit grid-cols-6 gap-swatch-gap">
          {none !== undefined && (
            <ToggleGroup.Item value={noColor} aria-label={none} title={none} className={swatch}>
              <span aria-hidden data-slot="no-color" className="size-swatch-dot rounded-chip border-2 border-muted-foreground" />
              {value === noColor && <CheckIcon className="absolute size-swatch-check text-foreground" />}
            </ToggleGroup.Item>
          )}
          {colors.map((color) => (
            <ToggleGroup.Item key={color.id} value={color.id} aria-label={color.name} title={color.name} className={swatch}>
              <ColorDot hex={color.color} className="size-swatch-dot" />
              {color.id === value && <CheckIcon className="absolute size-swatch-check text-background" />}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      )}
    </Loaded>
  );
}
