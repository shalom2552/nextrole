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

// The design's segmented look, shared with `SegmentedNav` and a list's view tabs: a tinted track, and choices as wide
// as their text whose chosen one is raised (here by the thumb, there by the current choice's own fill).
export const segmentedTrack = "inline-flex max-w-full gap-segment rounded-control border bg-panel-tint p-segment";
export const segmentedChoice =
  "relative flex h-segment-choice min-w-0 items-center justify-center rounded-item px-segment-x text-button text-muted-foreground hover:text-foreground max-md:min-w-button-hit";
export const segmentedCurrent = "bg-segment-thumb text-foreground";

// The thumb sits in the chosen choice, so CSS keeps it on that choice whatever the layout does (a font loading, a
// narrower row, a step across a size edge) with nothing to measure. Only a new value slides it: it starts over the last
// choice and the CSS transition carries it home.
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
    // Reading layout here makes the browser take that start before the transition is let back on.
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
          // On a phone the track is a finger tall, as the boxes beside it in a settings card are.
          className={cn(segmentedChoice, "data-[state=checked]:text-foreground max-md:h-segment-touch")}
        >
          {index === chosen && (
            // Behind every label, the one it slides past too. A transparent border, so the chosen one still shows where
            // forced colors drop the fill.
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
