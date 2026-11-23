import { columnFields, isDefaultColumns, type ListField, type ListState, toggleColumn, visibleFields, copy } from "@nextrole/shared";
import { type LucideIcon, RotateCcwIcon } from "lucide-react";
import { useId, useRef } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { PickerFooterAction, pickerRow } from "../components/picker/PickerMenu";
import { ColorDot } from "../option-lists/OptionBadge";
import type { ListControls } from "./list-controls";

export function columnsChanged({ columns }: ListState, fields: readonly ListField[]): string | null {
  if (fields.length === 0 || isDefaultColumns(columns, fields)) return null;
  return copy.lists.columns.shown(visibleFields(columns, fields).length, columnFields(fields).length);
}

export interface CheckRow {
  key: string;
  label: string;
  checked: boolean;
  fixed?: boolean;
  color?: string | undefined;
  note?: string | undefined;
}

interface CheckSectionProps {
  title: string;
  rows: readonly CheckRow[];
  onToggle: (key: string) => void;
  reset?: { label: string; icon?: LucideIcon; onSelect: () => void };
  touch: boolean;
  scrolls?: boolean;
}

export function CheckSection({ title, rows, onToggle, reset, touch, scrolls = false }: CheckSectionProps) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useId();

  function resetAll() {
    reset?.onSelect();
    root.current?.querySelector<HTMLElement>("[data-slot=checkbox]:not(:disabled)")?.focus();
  }

  return (
    <div ref={root} className={cn("flex flex-col", scrolls ? "min-h-columns flex-1" : "shrink-0")}>
      <div id={heading} className="shrink-0 px-picker-item-x py-picker-item-y text-field-label text-faint">
        {title}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: Chrome neither scrolls nor lets shrink what a fieldset holds, so the rows ran past the popover. */}
      <div role="group" aria-labelledby={heading} data-scroll={scrolls || undefined} className={cn("flex min-w-0 flex-col", scrolls && "min-h-0 overflow-x-hidden overflow-y-auto")}>
        {rows.map((row) => {
          const id = `${heading}-${row.key}`;
          return (
            <label key={row.key} htmlFor={id} className={cn(pickerRow(touch), "shrink-0 cursor-pointer has-disabled:cursor-default")}>
              <Checkbox
                id={id}
                checked={row.checked}
                disabled={row.fixed}
                aria-describedby={row.note === undefined ? undefined : `${id}-note`}
                onCheckedChange={() => onToggle(row.key)}
              />
              {row.color !== undefined && <ColorDot hex={row.color} />}
              <span className="min-w-0 truncate">{row.label}</span>
              {row.note !== undefined && (
                <span id={`${id}-note`} aria-hidden className="ml-auto shrink-0 text-faint">
                  {row.note}
                </span>
              )}
            </label>
          );
        })}
      </div>
      {reset && <PickerFooterAction label={reset.label} icon={reset.icon ?? RotateCcwIcon} touch={touch} onSelect={resetAll} />}
    </div>
  );
}

type ColumnsProps = Pick<ListControls, "fields" | "state" | "onChange"> & { touch: boolean };

export function ColumnsSection({ fields, state: { columns }, onChange, touch }: ColumnsProps) {
  const shown = new Set(visibleFields(columns, fields).map((field) => field.key));
  const rows = columnFields(fields).map((field) => ({ key: field.key, label: field.label, checked: shown.has(field.key), fixed: field.title }));
  return (
    <CheckSection
      title={copy.lists.columns.title}
      rows={rows}
      onToggle={(key) => onChange((state) => ({ columns: toggleColumn(state.columns, fields, key) }))}
      reset={isDefaultColumns(columns, fields) ? undefined : { label: copy.lists.columns.reset, onSelect: () => onChange({ columns: null }) }}
      touch={touch}
      scrolls
    />
  );
}
