import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePalette } from "./api";
import { ColorDot } from "./OptionBadge";

interface PalettePickerProps {
  value: string;
  label: string;
  disabled?: boolean;
  onChange: (colorId: string) => void;
}

export function PalettePicker({ value, label, disabled, onChange }: PalettePickerProps) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const current = palette.data?.find((color) => color.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="size-hit" aria-label={label} title={current?.name} disabled={disabled}>
          <ColorDot hex={current?.color} className="size-dot" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2">
        <div role="listbox" aria-label="Palette" className="grid grid-cols-6 gap-1">
          {palette.data?.map((color) => (
            <button
              key={color.id}
              type="button"
              role="option"
              aria-selected={color.id === value}
              aria-label={color.name}
              title={color.name}
              className="relative flex size-8 items-center justify-center rounded-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => {
                onChange(color.id);
                setOpen(false);
              }}
            >
              <ColorDot hex={color.color} className="size-5" />
              {color.id === value && <CheckIcon className="absolute size-3 text-background" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
