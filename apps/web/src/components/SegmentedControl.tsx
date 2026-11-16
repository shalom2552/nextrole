import { RadioGroup } from "radix-ui";
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface SegmentedControlProps<V extends string> {
  id?: string;
  label: string;
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

// The thumb is its own element under the choices, placed from the chosen one's box, so it can slide between choices of
// different widths; the box is read again whenever the control resizes (a font loading, a narrower row).
export function SegmentedControl<V extends string>({ id, label, options, value, onChange, invalid, describedBy, className }: SegmentedControlProps<V>) {
  const root = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const chosen = options.findIndex((option) => option.value === value);

  useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    function place() {
      const choice = box?.querySelectorAll<HTMLElement>('[data-slot="segmented-choice"]')[chosen];
      setThumb(choice ? { left: choice.offsetLeft, width: choice.offsetWidth } : null);
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    return () => observer.disconnect();
  }, [chosen]);

  return (
    <RadioGroup.Root
      ref={root}
      id={id}
      value={value}
      onValueChange={(next) => onChange(next as V)}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      orientation="horizontal"
      data-slot="segmented-control"
      className={cn("relative inline-flex max-w-full gap-segment align-top rounded-control border bg-panel-tint p-segment", className)}
    >
      {thumb && (
        // A transparent border, so the chosen one still shows where forced colors drop the fill.
        <span
          aria-hidden
          data-slot="segmented-thumb"
          className="absolute inset-y-segment left-0 rounded-item border border-transparent bg-segment-thumb transition-[translate,width]"
          style={{ translate: `${thumb.left}px`, width: thumb.width }}
        />
      )}
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          data-slot="segmented-choice"
          className="relative flex h-segment-choice min-w-0 items-center justify-center rounded-item px-segment-x text-button text-muted-foreground hover:text-foreground data-[state=checked]:text-foreground max-md:min-w-button-hit"
        >
          <span className="truncate">{option.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
