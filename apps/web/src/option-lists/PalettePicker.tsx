import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePalette } from "./api";
import { ColourDot } from "./OptionBadge";

interface PalettePickerProps {
  value: string;
  label: string;
  disabled?: boolean;
  onChange: (colourId: string) => void;
}

export function PalettePicker({ value, label, disabled, onChange }: PalettePickerProps) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const current = palette.data?.find((colour) => colour.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} title={current?.name} disabled={disabled}>
          <ColourDot hex={current?.colour} className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2">
        <div role="listbox" aria-label="Palette" className="grid grid-cols-6 gap-1">
          {palette.data?.map((colour) => (
            <button
              key={colour.id}
              type="button"
              role="option"
              aria-selected={colour.id === value}
              aria-label={colour.name}
              title={colour.name}
              className="relative flex size-8 items-center justify-center rounded-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => {
                onChange(colour.id);
                setOpen(false);
              }}
            >
              <ColourDot hex={colour.colour} className="size-5" />
              {colour.id === value && <CheckIcon className="absolute size-3 text-background" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
