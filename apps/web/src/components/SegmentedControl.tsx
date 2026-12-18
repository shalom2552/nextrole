import type { LucideIcon } from "lucide-react";
import { RadioGroup, ToggleGroup } from "radix-ui";
import { type ComponentProps, type KeyboardEvent, useRef, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { thumbChoice, useSlidingThumb } from "./sliding-thumb";

interface SegmentedControlProps<V extends string> extends Pick<ComponentProps<"div">, "onPointerDown" | "onKeyDown"> {
  id?: string;
  label: string;
  options: readonly { value: V; label: string; count?: number; icon?: LucideIcon; leading?: LucideIcon; short?: string }[];
  value: V;
  onChange: (value: V) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

export const segmentedTrack = "inline-flex max-w-full gap-segment rounded-control border bg-panel-tint p-segment";
export const segmentedChoice = "relative flex h-segment-choice min-w-0 items-center justify-center rounded-item px-segment-x text-button text-muted-foreground transition-colors hover:text-foreground";
export const segmentedHit = "pointer-coarse:min-w-button-hit";
export const segmentedCurrent = "text-foreground";
export const segmentedThumb = "bg-segment-thumb shadow-segment-thumb";
export const segmentedGrid = "grid grid-flow-col auto-cols-[minmax(max-content,1fr)]";
export const segmentedFill = "grid w-full shrink-0 grid-flow-col auto-cols-[minmax(max-content,1fr)]";

const arrowSteps: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

export function chooseRadioByArrow<V>(event: KeyboardEvent<HTMLElement>, options: readonly { value: V }[], value: V, onChange: (value: V) => void): boolean {
  const step = arrowSteps[event.key];
  const radios = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const at = radios.indexOf(event.target as HTMLElement);
  if (step === undefined || at < 0) return false;
  event.preventDefault();
  event.stopPropagation();
  const next = (at + step + radios.length) % radios.length;
  radios[next]?.focus();
  const option = options[next];
  if (option && option.value !== value) onChange(option.value);
  return true;
}

export function SegmentedControl<V extends string>({ id, label, options, value, onChange, disabled, invalid, describedBy, className, onPointerDown, onKeyDown }: SegmentedControlProps<V>) {
  const chosen = options.findIndex((option) => option.value === value);
  const { root, thumbAt } = useSlidingThumb<HTMLDivElement>(chosen);

  function chooseByArrow(event: KeyboardEvent<HTMLDivElement>) {
    if (!disabled && chooseRadioByArrow(event, options, value, onChange)) onKeyDown?.(event);
  }

  return (
    <RadioGroup.Root
      ref={root}
      id={id}
      value={value}
      onValueChange={(next) => onChange(next as V)}
      disabled={disabled}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onKeyDownCapture={chooseByArrow}
      orientation="horizontal"
      data-slot="segmented-control"
      className={cn(segmentedTrack, "relative isolate align-top", className)}
    >
      {options.map((option, index) => {
        const Icon = option.icon;
        const Leading = option.leading;
        const thumbMark = thumbAt(index, segmentedThumb);
        const choice = {
          value: option.value,
          ...thumbChoice,
          "data-slot": "segmented-choice",
          className: cn(segmentedChoice, segmentedHit, "data-[state=checked]:text-foreground disabled:opacity-disabled"),
        };
        if (!Icon && option.short === undefined)
          return (
            <RadioGroup.Item key={option.value} {...choice}>
              {thumbMark}
              {Leading && <Leading aria-hidden className="mr-button-gap size-icon shrink-0" />}
              <span className="truncate">{option.label}</span>
              {option.count !== undefined && (
                <>
                  {" "}
                  <span className="ms-chips text-count text-faint tabular-nums">{option.count}</span>
                </>
              )}
            </RadioGroup.Item>
          );
        return (
          <Tooltip key={option.value}>
            <RadioGroup.Item {...choice} aria-label={option.label} asChild>
              <TooltipTrigger>
                {thumbMark}
                {Icon ? <Icon aria-hidden className="size-icon" /> : option.short}
              </TooltipTrigger>
            </RadioGroup.Item>
            <TooltipContent>{option.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </RadioGroup.Root>
  );
}

interface SegmentedTogglesProps<V extends string> {
  id?: string;
  label: string;
  options: readonly { value: V; label: string; short: string }[];
  value: readonly V[];
  onChange: (value: V[]) => void;
  invalid?: boolean;
  describedBy?: string;
}

export function SegmentedToggles<V extends string>({ id, label, options, value, onChange, invalid, describedBy }: SegmentedTogglesProps<V>) {
  return (
    <ToggleGroup.Root
      id={id}
      type="multiple"
      value={[...value]}
      onValueChange={(next) => onChange(next as V[])}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      role="group"
      data-slot="toggle-chips"
      className="flex w-full min-w-0 gap-chips"
    >
      {options.map((option) => (
        <ToggleChip key={option.value} value={option.value} label={option.label} short={option.short} />
      ))}
    </ToggleGroup.Root>
  );
}

function ToggleChip({ value, label, short }: { value: string; label: string; short: string }) {
  const [open, setOpen] = useState(false);
  const over = useRef(false);
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && over.current)}>
      <ToggleGroup.Item
        value={value}
        aria-label={label}
        data-slot="toggle-chip"
        className="relative flex h-control min-w-0 flex-1 basis-0 items-center justify-center rounded-control bg-muted text-field-label text-muted-foreground transition-colors hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
        asChild
      >
        <TooltipTrigger
          onPointerEnter={() => {
            over.current = true;
          }}
          onPointerLeave={() => {
            over.current = false;
          }}
        >
          {short}
        </TooltipTrigger>
      </ToggleGroup.Item>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
