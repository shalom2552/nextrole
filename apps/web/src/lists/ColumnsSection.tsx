import { columnFields, isDefaultColumns, type ListField, type ListState, toggleColumn, visibleFields, copy } from "@nextrole/shared";
import { RotateCcwIcon } from "lucide-react";
import { useId, useRef } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { PickerFooterAction, pickerRow } from "../components/picker/PickerMenu";
import type { ListControls } from "./list-controls";

export function columnsChanged({ columns }: ListState, fields: readonly ListField[]): string | null {
  if (fields.length === 0 || isDefaultColumns(columns, fields)) return null;
  return copy.lists.columns.shown(visibleFields(columns, fields).length, columnFields(fields).length);
}

type ColumnsProps = Pick<ListControls, "fields" | "state" | "onChange"> & { touch: boolean };

// Several columns change in one visit, so the list sits in the Display panel itself, not behind a box. A pointer's
// popover keeps the rows above and below it in view, so only this list scrolls there; on a phone the sheet scrolls.
export function ColumnsSection({ fields, state: { columns }, onChange, touch }: ColumnsProps) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useId();
  const shown = new Set(visibleFields(columns, fields).map((field) => field.key));

  function reset() {
    onChange({ columns: null });
    // The button goes with the change, so focus would fall out of the panel.
    root.current?.querySelector<HTMLElement>("[data-slot=checkbox]:not(:disabled)")?.focus();
  }

  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col">
      <div id={heading} className="shrink-0 px-picker-item-x py-picker-item-y text-field-label text-faint">
        {copy.lists.columns.title}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: Chrome neither scrolls nor lets shrink what a fieldset holds, so the rows ran past the popover. */}
      <div role="group" aria-labelledby={heading} className={cn("flex min-w-0 flex-col", !touch && "min-h-0 overflow-x-hidden overflow-y-auto")}>
        {columnFields(fields).map((field) => (
          <label key={field.key} htmlFor={`${heading}-${field.key}`} className={cn(pickerRow(touch), "shrink-0 cursor-pointer has-disabled:cursor-default")}>
            <Checkbox
              id={`${heading}-${field.key}`}
              checked={shown.has(field.key)}
              disabled={field.title}
              onCheckedChange={() => onChange((state) => ({ columns: toggleColumn(state.columns, fields, field.key) }))}
            />
            <span className="min-w-0 truncate">{field.label}</span>
          </label>
        ))}
      </div>
      {!isDefaultColumns(columns, fields) && <PickerFooterAction label={copy.lists.columns.reset} icon={RotateCcwIcon} touch={touch} onSelect={reset} />}
    </div>
  );
}
