import { columnFields, isDefaultColumns, type ListField, toggleColumn, visibleFields } from "@jobtracker/shared";
import { Columns3Icon, RotateCcwIcon } from "lucide-react";
import { useRef } from "react";
import { CommandItem } from "@/components/ui/command";
import { PickerCommand, PickerFooterAction, PickerList, pickerItem } from "../components/picker/PickerMenu";
import type { ToolbarMenu, ToolbarMenuProps } from "./ToolbarMenu";

const title = "Columns";

function shownOf(columns: readonly string[] | null, fields: readonly ListField[]) {
  if (fields.length === 0 || isDefaultColumns(columns, fields)) return null;
  return { shown: visibleFields(columns, fields).length, total: columnFields(fields).length };
}

export const columnsMenu: ToolbarMenu = {
  id: "columns",
  title,
  display: true,
  face: ({ columns }, fields) => {
    const changed = shownOf(columns, fields);
    if (!changed) return { icon: Columns3Icon, text: title, name: title, value: "Default" };
    const count = `${changed.shown} of ${changed.total}`;
    return { icon: Columns3Icon, text: title, detail: count, name: `${title}, ${count} shown`, value: count };
  },
  changed: ({ columns }, fields) => {
    const changed = shownOf(columns, fields);
    return changed && `${changed.shown} of ${changed.total} columns shown`;
  },
  Body: ColumnsBody,
};

// Stays open, so several columns change in one visit.
function ColumnsBody({ fields, state: { columns }, onChange, touch }: ToolbarMenuProps) {
  const root = useRef<HTMLDivElement>(null);
  const shown = new Set(visibleFields(columns, fields).map((field) => field.key));
  const item = pickerItem(touch);

  function reset() {
    onChange({ columns: null });
    // The row goes with the change, so focus would fall out of the menu.
    root.current?.querySelector<HTMLElement>("[cmdk-list]")?.focus();
  }

  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col">
      <PickerCommand>
        <PickerList label="Shown columns" touch={touch}>
          {columnFields(fields).map((field) => (
            <CommandItem
              key={field.key}
              value={field.key}
              data-checked={shown.has(field.key)}
              aria-checked={shown.has(field.key)}
              disabled={field.title}
              onSelect={() => onChange((state) => ({ columns: toggleColumn(state.columns, fields, field.key) }))}
              className={item}
            >
              <span className="min-w-0 truncate">{field.label}</span>
            </CommandItem>
          ))}
        </PickerList>
      </PickerCommand>
      {!isDefaultColumns(columns, fields) && <PickerFooterAction label="Reset columns" icon={RotateCcwIcon} touch={touch} onSelect={reset} />}
    </div>
  );
}
