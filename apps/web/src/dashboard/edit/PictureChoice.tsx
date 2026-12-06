import { RadioGroup } from "radix-ui";
import { type CSSProperties, useId } from "react";
import { chooseRadioByArrow } from "../../components/SegmentedControl";
import { type Drawing, Picture } from "./pictures";

interface PictureChoiceProps<V extends string | number> {
  label: string;
  drawing: Drawing;
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}

export function PictureChoice<V extends string | number>({ label, drawing, options, value, onChange }: PictureChoiceProps<V>) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-label">
      <span id={labelId} className="text-field-label text-muted-foreground">
        {label}
      </span>
      <RadioGroup.Root
        aria-labelledby={labelId}
        value={String(value)}
        onValueChange={(next) => {
          const picked = options.find((option) => String(option.value) === next);
          if (picked) onChange(picked.value);
        }}
        onKeyDownCapture={(event) => chooseRadioByArrow(event, options, value, onChange)}
        data-slot="picture-choice"
        style={{ "--picture-tiles": `repeat(${options.length},minmax(0,1fr))` } as CSSProperties}
        className="grid grid-cols-(--picture-tiles) gap-picture-tiles"
      >
        {options.map((option) => (
          <RadioGroup.Item
            key={option.value}
            value={String(option.value)}
            data-slot="picture-tile"
            className="group/tile flex min-w-0 flex-col items-center gap-picture-tiles rounded-control border bg-background px-picture-tile-x py-picture-tile-y text-caption text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:bg-primary-tint data-[state=checked]:text-foreground"
          >
            <Picture of={drawing} value={option.value} />
            <span className="max-w-full truncate">{option.label}</span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
