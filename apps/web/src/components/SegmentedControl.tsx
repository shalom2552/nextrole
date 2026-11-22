import { RadioGroup } from "radix-ui";
import { useLayoutEffect, useRef } from "react";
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

export const segmentedTrack = "inline-flex max-w-full gap-segment rounded-control border bg-panel-tint p-segment";
export const segmentedChoice =
  "relative flex h-segment-choice min-w-0 items-center justify-center rounded-item px-segment-x text-button text-muted-foreground hover:text-foreground max-md:min-w-button-hit";
export const segmentedCurrent = "bg-segment-thumb text-foreground";

export function SegmentedControl<V extends string>({ id, label, options, value, onChange, invalid, describedBy, className }: SegmentedControlProps<V>) {
  const root = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const chosen = options.findIndex((option) => option.value === value);
  const shown = useRef(chosen);

  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = chosen;
    const moving = thumb.current;
    const choices = root.current?.querySelectorAll<HTMLElement>('[data-slot="segmented-choice"]');
    const was = choices?.[from];
    const now = choices?.[chosen];
    if (from === chosen || !moving || !was || !now) return;
    moving.style.transition = "none";
    moving.style.left = `${was.offsetLeft - now.offsetLeft}px`;
    moving.style.right = `${now.offsetLeft + now.offsetWidth - was.offsetLeft - was.offsetWidth}px`;
    moving.getBoundingClientRect();
    moving.style.transition = "";
    moving.style.left = "";
    moving.style.right = "";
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
      className={cn(segmentedTrack, "relative isolate align-top", className)}
    >
      {options.map((option, index) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          data-slot="segmented-choice"
          className={cn(segmentedChoice, "data-[state=checked]:text-foreground")}
        >
          {index === chosen && (
            <span
              ref={thumb}
              aria-hidden
              data-slot="segmented-thumb"
              className="absolute inset-0 -z-1 rounded-item border border-transparent bg-segment-thumb transition-[left,right]"
            />
          )}
          <span className="truncate">{option.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
