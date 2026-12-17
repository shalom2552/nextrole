import { copy } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { Slot, ToggleGroup } from "radix-ui";
import { type CSSProperties, type ReactNode, type Ref, useCallback, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { Loaded } from "../components/LoadError";
import { type PickerOpener, PickerSurface, type PickerSurfaceBase, SheetBody, usePickerSheet } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { useDialogStack, useDialogView } from "../components/ResponsiveDialog";
import { equalGrid } from "../components/tile-rows";
import { useTilesAcross } from "../components/Tiles";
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
  const palette = usePalette({ refetchOnMount: false });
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
}

function focusIfSurfaceHas(root: HTMLDivElement | null) {
  const surface = document.activeElement;
  if (!root || !(surface instanceof HTMLElement) || surface === root || !surface.contains(root)) return;
  (root.querySelector<HTMLElement>('[data-state="on"]') ?? root.querySelector<HTMLElement>("button"))?.focus();
}

const cell = "size-swatch-cell";
const grid = "grid w-full grid-cols-(--swatch-columns) justify-items-center gap-swatch-cell-gap";

function PaletteSwatches({ value, onChange, none }: PaletteSwatchesProps) {
  const palette = usePalette({ refetchOnMount: false });
  const [measure, across] = useTilesAcross("--spacing-swatch-cell");
  const root = useCallback(
    (element: HTMLDivElement | null) => {
      measure(element);
      focusIfSurfaceHas(element);
    },
    [measure],
  );
  const columns = (count: number) => ({ "--swatch-columns": `repeat(${equalGrid(count, across).columns},minmax(0,1fr))` }) as CSSProperties;
  const swatch = cn("relative flex items-center justify-center rounded-control transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", cell);
  return (
    <Loaded
      query={palette}
      title={copy.optionLists.colors.loadError}
      inline
      loading={
        <div ref={measure} role="status" aria-label={copy.common.loadingLabel} style={columns(loadingSwatches.length)} className={grid}>
          {loadingSwatches.map((key) => (
            <Skeleton key={key} className={cell} />
          ))}
        </div>
      }
    >
      {(colors) => (
        <ToggleGroup.Root
          ref={root}
          type="single"
          value={value}
          onValueChange={(next) => onChange(next || value)}
          aria-label={copy.optionLists.colors.pickerLabel}
          style={columns(colors.length + (none === undefined ? 0 : 1))}
          className={grid}
        >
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
  const { touch } = usePickerSheet();
  const stack = useDialogStack();
  if (touch && stack && surface.trigger) {
    return (
      <Slot.Root
        onClick={() =>
          stack.push({
            title: colorWords.choose,
            content: <PaletteView value={value} withNone={withNone} onPick={onPick} />,
          })
        }
      >
        {surface.trigger}
      </Slot.Root>
    );
  }
  return (
    <PickerSurface {...surface} onOpenChange={onOpenChange} title={colorWords.choose} slot="palette-surface" className="w-relation-picker">
      {() => (
        <PaletteColors
          value={value}
          withNone={withNone}
          onPick={(next) => {
            onPick(next);
            onOpenChange(false);
          }}
        />
      )}
    </PickerSurface>
  );
}

function PaletteView({ value, withNone, onPick }: PaletteColorsProps) {
  const view = useDialogView();
  return (
    <SheetBody slot="palette-surface" form>
      <PaletteColors
        value={value}
        withNone={withNone}
        onPick={(next) => {
          onPick(next);
          view.close();
        }}
      />
    </SheetBody>
  );
}

interface PaletteColorsProps {
  value: string | null;
  withNone?: boolean;
  onPick: (colorId: string | null) => void;
}

export function PaletteColors({ value, withNone = true, onPick }: PaletteColorsProps) {
  return <PaletteSwatches value={value ?? noColor} none={withNone ? colorWords.none : undefined} onChange={(next) => onPick(next === noColor ? null : next)} />;
}

interface PaletteSelectProps {
  id?: string;
  label: string;
  value: string | null;
  placeholder?: string;
  describedBy?: string;
  withNone?: boolean;
  onChange: (colorId: string | null) => void;
}

export function PaletteSelect({ id, label, value, placeholder = copy.common.none, describedBy, withNone = true, onChange }: PaletteSelectProps) {
  const palette = usePalette({ refetchOnMount: false });
  const [open, setOpen] = useState(false);
  const current = value === null ? undefined : palette.data?.find((color) => color.id === value);
  const unnamed = value !== null && palette.data === undefined;
  return (
    <PaletteSurface
      open={open}
      onOpenChange={setOpen}
      value={value}
      withNone={withNone}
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

interface AnchoredPaletteTarget<T> {
  item: T;
  value: string | null;
  opener: HTMLElement;
}

interface AnchoredPaletteOptions<T> {
  withNone?: boolean;
  onCommit: (item: T, next: string | null) => void;
}

export function useAnchoredPalette<T>({ withNone = true, onCommit }: AnchoredPaletteOptions<T>): {
  choose: (item: T, value: string | null, opener: HTMLElement) => void;
  picker: ReactNode;
} {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<AnchoredPaletteTarget<T> | null>(null);
  const picked = useRef<string | null | undefined>(undefined);
  const commit = useRef(onCommit);
  commit.current = onCommit;

  const choose = useCallback((item: T, value: string | null, opener: HTMLElement) => {
    picked.current = undefined;
    setTarget({ item, value, opener });
    setOpen(true);
  }, []);

  function afterClose() {
    const next = picked.current;
    picked.current = undefined;
    if (!target || next === undefined || next === target.value) return;
    commit.current(target.item, next);
  }

  const picker = target && (
    <PaletteSurface
      open={open}
      onOpenChange={setOpen}
      anchor={target.opener}
      align="end"
      afterClose={afterClose}
      value={target.value}
      withNone={withNone}
      onPick={(next) => {
        picked.current = next;
      }}
    />
  );
  return { choose, picker };
}
