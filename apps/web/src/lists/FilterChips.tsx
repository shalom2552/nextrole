import type { ListField, ListFilter } from "@jobtracker/shared";
import { PlusIcon, XIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { follows, PickerSurface, tabStops } from "../components/picker/PickerSurface";
import { useScrollEdges } from "../components/scroll-edges";
import { focusFirst } from "../components/return-focus";
import { colorStyle } from "../option-lists/OptionBadge";
import { dropFilter } from "./filter-editors/filter-change";
import { filterCondition } from "./filter-editors/filter-ui";
import { FilterEditor, FilterMenu } from "./FilterMenu";
import type { ListControls } from "./list-controls";

interface Chip {
  field: ListField;
  // None while its editor stays open after its last option was unchecked.
  filter: ListFilter | undefined;
}

interface Refocus {
  // Whether the chip, or the chips, focus was on have left the row.
  gone: (keys: readonly string[]) => boolean;
  at: number;
  before: HTMLElement | null;
}

function stopBefore(node: HTMLElement | null): HTMLElement | null {
  if (!node) return null;
  return tabStops(document.body).findLast((stop) => !node.contains(stop) && follows(stop, node)) ?? null;
}

// It should stay mounted: it is what moves focus on when the last chip leaves. With no chips it holds only Add filter, and
// is marked `data-filtered` while it holds any, which shows the toolbar's row.
export function FilterChips(controls: ListControls) {
  const { fields, state, onChange, context } = controls;
  const [editing, setEditing] = useState<{ field: string; at: number } | null>(null);
  const root = useRef<HTMLUListElement>(null);
  const refocus = useRef<Refocus | null>(null);

  const chips: Chip[] = state.filters.flatMap((filter) => {
    const field = fields.find((candidate) => candidate.key === filter.field);
    return field ? [{ field, filter }] : [];
  });
  // Unchecking a filter's last option removes it; its chip stays while the editor is open, or the editor would close
  // under the user's finger.
  const held = editing && !chips.some((chip) => chip.field.key === editing.field) ? fields.find((field) => field.key === editing.field) : undefined;
  if (editing && held) chips.splice(Math.min(editing.at, chips.length), 0, { field: held, filter: undefined });
  const keys = chips.map((chip) => chip.field.key);

  // A removed chip took focus with it: it goes to the chip now in its place, else the one before, else to the control
  // before the row.
  useLayoutEffect(() => {
    const pending = refocus.current;
    if (!pending?.gone(keys)) return;
    refocus.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    const buttons = [...(root.current?.querySelectorAll<HTMLElement>("[data-chip-edit]") ?? [])];
    focusFirst([buttons[Math.min(pending.at, buttons.length - 1)], pending.before]);
  });

  function leaving(at: number, gone: Refocus["gone"]) {
    refocus.current = { at, gone, before: stopBefore(root.current) };
  }

  function remove(chip: Chip, at: number) {
    leaving(at, (keys) => !keys.includes(chip.field.key));
    setEditing(null);
    onChange(dropFilter(chip.field.key));
  }

  const { more, measure } = useScrollEdges(root);

  return (
    // A phone scrolls the chips inside their row, never the page; the row is a tap tall so their tap areas fit in it. From
    // `md` the chips wrap. Add filter ends the row as its last item, so it scrolls and wraps with the chips.
    <ul
      ref={root}
      aria-label="Filters"
      data-slot="filter-chips"
      data-filtered={chips.length > 0 || undefined}
      data-more={more}
      onScroll={measure}
      className="flex min-w-0 items-center gap-chips max-md:min-h-button-hit max-md:scroll-fade max-md:overflow-x-auto md:flex-wrap"
    >
      {chips.map((chip, at) => {
        const condition = chip.filter && filterCondition(chip.filter, chip.field, context);
        const text = condition ? `${chip.field.label}: ${condition}` : chip.field.label;
        return (
          <li
            key={chip.field.key}
            style={colorStyle(undefined)}
            // On a phone narrower than the row by its fade, so scrolling to a chip shows its × clear of the fade.
            className="flex h-filter-chip-target max-w-filter-chip shrink-0 items-center rounded-chip bg-option-tint text-foreground max-md:h-button-touch max-md:max-w-[calc(100%-var(--spacing-scroll-fade))]"
          >
            <PickerSurface
              open={editing?.field === chip.field.key}
              onOpenChange={(open) => {
                if (!open && !chip.filter) leaving(at, (keys) => !keys.includes(chip.field.key));
                setEditing(open ? { field: chip.field.key, at } : null);
              }}
              title="Filter"
              slot="toolbar-menu"
              className="w-filter-menu"
              trigger={
                // Marked important to win over the unlayered button rules in `index.css`, which round every corner alike and
                // mute a ghost button's text.
                <Button
                  variant="ghost"
                  size="xs"
                  data-chip-edit=""
                  title={text}
                  className="h-full min-w-0 shrink rounded-l-chip! rounded-r-none! pr-inline pl-chip-x text-button text-foreground!"
                >
                  <span className="truncate">
                    {chip.field.label}
                    {condition && (
                      <>
                        : <span className="text-filter-value">{condition}</span>
                      </>
                    )}
                  </span>
                </Button>
              }
            >
              {(inSheet) => (
                <FilterEditor
                  field={chip.field}
                  controls={controls}
                  touch={inSheet}
                  onRemoved={() => {
                    leaving(at, (keys) => !keys.includes(chip.field.key));
                    setEditing(null);
                  }}
                />
              )}
            </PickerSurface>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Remove ${chip.field.label} filter`}
              className="size-filter-chip-target rounded-l-none! rounded-r-chip! text-faint"
              onClick={() => remove(chip, at)}
            >
              <XIcon />
            </Button>
          </li>
        );
      })}
      <li className="flex shrink-0">
        <FilterMenu
          {...controls}
          trigger={
            <Button variant="ghost" size="sm" aria-label="Add filter" className="shrink-0">
              <PlusIcon aria-hidden />
              Filter
            </Button>
          }
        />
      </li>
    </ul>
  );
}
