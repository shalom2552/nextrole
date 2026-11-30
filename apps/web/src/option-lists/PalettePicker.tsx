import { copy } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { type Ref, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { Loaded } from "../components/LoadError";
import { type PickerOpener, PickerSurface, type PickerSurfaceBase } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { loadFailure } from "../api/query-client";
import { usePalette } from "./api";
import { ColorDot } from "./OptionBadge";

const loadingSwatches = ["a", "b", "c", "d", "e", "f"];

const noColor = "none";

export function NoColorMark({ className }: { className: string }) {
  return (
    <svg aria-hidden data-slot="no-color" className={cn("shrink-0 text-muted-foreground", className)}>
      <circle cx="50%" cy="50%" fill="none" stroke="currentColor" pathLength="12" strokeDasharray="1 1" />
    </svg>
  );
}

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
  return (
    <PaletteSurface
      open={open}
      onOpenChange={setOpen}
      value={value}
      withNone={false}
      onPick={(next) => {
        if (next && next !== value) onChange(next);
      }}
      trigger={<IconButton ref={ref} label={label} tooltip={current?.name ?? label} icon={<ColorDot hex={current?.color} className="size-dot" />} disabled={disabled} />}
    />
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

function PaletteSwatches({ value, onChange, none, touch = false }: PaletteSwatchesProps) {
  const palette = usePalette();
  const cell = touch ? "h-button-hit w-full" : "size-swatch";
  const grid = touch ? "grid w-full grid-cols-[repeat(auto-fit,minmax(var(--spacing-swatch-cell),1fr))]" : "grid w-fit grid-cols-6 gap-swatch-gap";
  const swatch = cn("relative flex items-center justify-center rounded-control hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", cell);
  return (
    <Loaded
      query={palette}
      title={copy.optionLists.colors.loadError}
      inline
      className={touch ? "w-full" : "w-relation-picker"}
      loading={
        <div role="status" aria-label={copy.common.loadingLabel} className={grid}>
          {loadingSwatches.map((key) => (
            <Skeleton key={key} className={cell} />
          ))}
        </div>
      }
    >
      {(colors) => (
        <ToggleGroup.Root ref={focusIfSurfaceHas} type="single" value={value} onValueChange={(next) => onChange(next || value)} aria-label={copy.optionLists.colors.pickerLabel} className={grid}>
          {none !== undefined && (
            <ToggleGroup.Item value={noColor} aria-label={none} title={none} className={swatch}>
              <NoColorMark className="size-swatch-dot" />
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

const colorWords = copy.optionLists.colors;

type PaletteSurfaceProps = Omit<PickerSurfaceBase, "title" | "slot" | "children"> & PickerOpener & { value: string | null; withNone?: boolean; onPick: (colorId: string | null) => void };

export function PaletteSurface({ value, withNone = true, onPick, onOpenChange, ...surface }: PaletteSurfaceProps) {
  return (
    <PickerSurface {...surface} onOpenChange={onOpenChange} title={colorWords.choose} slot="palette-surface">
      {(inSheet) => (
        <PaletteColors
          value={value}
          withNone={withNone}
          touch={inSheet}
          onPick={(next) => {
            onPick(next);
            onOpenChange(false);
          }}
        />
      )}
    </PickerSurface>
  );
}

interface PaletteColorsProps {
  value: string | null;
  withNone?: boolean;
  touch: boolean;
  onPick: (colorId: string | null) => void;
}

export function PaletteColors({ value, withNone = true, touch, onPick }: PaletteColorsProps) {
  return <PaletteSwatches value={value ?? noColor} none={withNone ? colorWords.none : undefined} touch={touch} onChange={(next) => onPick(next === noColor ? null : next)} />;
}

interface PaletteSelectProps {
  id?: string;
  label: string;
  value: string | null;
  placeholder?: string;
  describedBy?: string;
  onChange: (colorId: string | null) => void;
}

export function PaletteSelect({ id, label, value, placeholder = copy.common.none, describedBy, onChange }: PaletteSelectProps) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const current = value === null ? undefined : palette.data?.find((color) => color.id === value);
  const unnamed = value !== null && palette.data === undefined;
  return (
    <PaletteSurface
      open={open}
      onOpenChange={setOpen}
      value={value}
      onPick={(next) => {
        if (next !== value) onChange(next);
      }}
      trigger={
        <PickerTrigger
          role="combobox"
          id={id}
          aria-label={label}
          aria-describedby={describedBy}
          aria-expanded={open}
          text={current?.name}
          placeholder={unnamed && loadFailure(palette) ? copy.optionLists.picker.notLoaded : placeholder}
          loading={unnamed && !loadFailure(palette)}
          leading={current ? <ColorDot hex={current.color} className="size-option-dot" /> : <NoColorMark className="size-option-dot" />}
        />
      }
    />
  );
}
