import { columnFields, isDefaultColumns, type ListField, type ListState, toggleColumn, visibleFields, copy } from "@nextrole/shared";
import { type LucideIcon, RotateCcwIcon } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { bleed, pickerRow } from "../components/picker/PickerMenu";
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
  action?: { label: string; text?: string; icon: LucideIcon; onSelect: () => void } | undefined;
  touch: boolean;
  scrolls?: boolean;
  sticky?: boolean;
}

export function CheckSection({ title, rows, onToggle, action, touch, scrolls = false, sticky = false }: CheckSectionProps) {
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const heading = useId();

  useEffect(() => {
    const scroller = sticky ? root.current?.closest<HTMLElement>("[data-scroll]") : null;
    if (!scroller) return;
    const mark = () => {
      const top = head.current?.getBoundingClientRect();
      const rows = group.current?.getBoundingClientRect();
      head.current?.toggleAttribute("data-stuck", !!top && !!rows && rows.top < top.bottom - 0.5 && rows.bottom > top.bottom);
    };
    mark();
    scroller.addEventListener("scroll", mark, { passive: true });
    return () => scroller.removeEventListener("scroll", mark);
  }, [sticky]);

  function act() {
    action?.onSelect();
    root.current?.querySelector<HTMLElement>("[data-slot=checkbox]:not(:disabled)")?.focus();
  }

  const list = (
    // biome-ignore lint/a11y/useSemanticElements: Chrome neither scrolls nor lets shrink what a fieldset holds, so the rows ran past the popover.
    <div ref={group} role="group" aria-labelledby={heading} className="flex min-w-0 shrink-0 flex-col">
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
  );

  return (
    <div ref={root} className={cn("flex min-w-0 flex-col", scrolls ? "min-h-columns flex-1" : "shrink-0")}>
      <div
        ref={head}
        data-slot="check-section-head"
        className={cn("flex shrink-0 flex-col", sticky && cn(bleed, "sticky top-0 z-10 bg-popover data-stuck:shadow-[0_var(--spacing-hairline)_0_var(--border)]"))}
      >
        <div className={cn("flex items-center justify-between gap-picker-x px-picker-item-x", touch ? "min-h-button-hit" : "min-h-control-sm")}>
          <span id={heading} className="min-w-0 truncate text-field-label text-faint">
            {title}
          </span>
          {action && (
            <Button
              variant="ghost"
              size="sm"
              data-edge="end"
              aria-label={action.text === undefined ? undefined : action.label}
              className="text-primary-ink! max-md:text-field-label"
              onClick={act}
            >
              <action.icon data-icon="inline-start" />
              {action.text ?? action.label}
            </Button>
          )}
        </div>
      </div>
      {scrolls ? (
        <div data-scroll className="flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto">
          {list}
        </div>
      ) : (
        list
      )}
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
      action={isDefaultColumns(columns, fields) ? undefined : { label: copy.lists.columns.reset, text: copy.common.reset, icon: RotateCcwIcon, onSelect: () => onChange({ columns: null }) }}
      touch={touch}
      scrolls
    />
  );
}
