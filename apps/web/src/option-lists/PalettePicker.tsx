import { CheckIcon } from "lucide-react";
import { type Ref, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePalette } from "./api";
import { ColorDot } from "./OptionBadge";

interface PalettePickerProps {
  value: string;
  label: string;
  disabled?: boolean;
  onChange: (colorId: string) => void;
  // The trigger, for opening the picker from elsewhere (a row's menu).
  ref?: Ref<HTMLButtonElement>;
}

export function PalettePicker({ value, label, disabled, onChange, ref }: PalettePickerProps) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const current = palette.data?.find((color) => color.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button ref={ref} variant="ghost" size="icon-sm" className="size-hit" aria-label={label} title={current?.name} disabled={disabled}>
          <ColorDot hex={current?.color} className="size-dot" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-swatch-gap">
        <div role="listbox" aria-label="Palette" className="grid grid-cols-6 gap-swatch-gap">
          {palette.data?.map((color) => (
            <button
              key={color.id}
              type="button"
              role="option"
              aria-selected={color.id === value}
              aria-label={color.name}
              title={color.name}
              className="relative flex size-swatch items-center justify-center rounded-control hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => {
                onChange(color.id);
                setOpen(false);
              }}
            >
              <ColorDot hex={color.color} className="size-swatch-dot" />
              {color.id === value && <CheckIcon className="absolute size-swatch-check text-background" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
