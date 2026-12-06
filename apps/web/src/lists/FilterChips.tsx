import { copy } from "@nextrole/shared";
import type { ListField, ListFilter } from "@nextrole/shared";
import { ArchiveIcon, XIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "../components/IconButton";
import { follows, PickerSurface, tabStops } from "../components/picker/PickerSurface";
import { useScrollEdges, useSidewaysWheel } from "../components/scroll-edges";
import { focusFirst } from "../components/return-focus";
import { colorStyle } from "../option-lists/OptionBadge";
import { dropFilter } from "./filter-editors/filter-change";
import { filterCondition } from "./filter-editors/filter-ui";
import { FilterEditor } from "./FilterButton";
import type { ListControls } from "./list-controls";

interface Chip {
  field: ListField;
  filter: ListFilter | undefined;
}

interface Refocus {
  gone: (keys: readonly string[]) => boolean;
  at: number;
  before: HTMLElement | null;
}

function stopBefore(node: HTMLElement | null): HTMLElement | null {
  if (!node) return null;
  return tabStops(document.body).findLast((stop) => !node.contains(stop) && follows(stop, node)) ?? null;
}

const chipLook = "flex h-control-sm max-w-full shrink-0 items-center rounded-chip bg-option-tint text-foreground max-md:max-w-[calc(100%-var(--spacing-scroll-fade))]";

export function FilterChips({ archived = 0, ...controls }: ListControls & { archived?: number }) {
  const { fields, state, onChange, context } = controls;
  const [editing, setEditing] = useState<{ field: string; at: number } | null>(null);
  const root = useRef<HTMLUListElement>(null);
  const refocus = useRef<Refocus | null>(null);

  const chips: Chip[] = state.filters.flatMap((filter) => {
    const field = fields.find((candidate) => candidate.key === filter.field);
    return field ? [{ field, filter }] : [];
  });
  const held = editing && !chips.some((chip) => chip.field.key === editing.field) ? fields.find((field) => field.key === editing.field) : undefined;
  if (editing && held) chips.splice(Math.min(editing.at, chips.length), 0, { field: held, filter: undefined });
  const keys = chips.map((chip) => chip.field.key);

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

  function hideArchived() {
    leaving(chips.length, () => !root.current?.querySelector("[data-chip=archived]"));
    onChange({ showArchived: false });
  }

  const { more, measure } = useScrollEdges(root);
  useSidewaysWheel(root);

  return (
    <ul
      ref={root}
      aria-label={copy.lists.filter.filters}
      data-slot="filter-chips"
      data-more={more}
      onScroll={measure}
      className="flex min-w-0 items-center gap-chips max-md:gap-buttons empty:hidden pointer-coarse:min-h-button-hit max-md:edge-fade max-md:overflow-x-auto max-md:overscroll-x-contain md:flex-wrap"
    >
      {chips.map((chip, at) => {
        const condition = chip.filter && filterCondition(chip.filter, chip.field, context);
        const text = copy.lists.filter.chip(chip.field.label, condition || null);
        return (
          <li
            key={chip.field.key}
            style={colorStyle(undefined)}
            className={chipLook}
          >
            <PickerSurface
              open={editing?.field === chip.field.key}
              onOpenChange={(open) => {
                if (!open && !chip.filter) leaving(at, (keys) => !keys.includes(chip.field.key));
                setEditing(open ? { field: chip.field.key, at } : null);
              }}
              title={copy.lists.filter.title}
              slot="toolbar-menu"
              className="w-filter-menu"
              trigger={
                <Button
                  variant="ghost"
                  size="sm"
                  data-chip-edit=""
                  title={text}
                  className="h-full min-w-0 shrink rounded-s-chip! rounded-e-none! pe-inline ps-chip-x text-button text-foreground!"
                >
                  <span className="truncate leading-(--spacing-stacked-line)">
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
            <IconButton
              label={copy.lists.filter.removeChip(chip.field.label)}
              tooltip={copy.lists.filter.remove}
              icon={XIcon}
              tone="default"
              className="rounded-s-none! rounded-e-chip! text-faint"
              onClick={() => remove(chip, at)}
            />
          </li>
        );
      })}
      {state.showArchived && (
        <li data-chip="archived" style={colorStyle(undefined)} className={chipLook}>
          <span className="flex min-w-0 items-center gap-icon-label pe-inline ps-chip-x text-button">
            <ArchiveIcon aria-hidden className="size-icon shrink-0 text-faint" />
            <span className="truncate" title={copy.lists.display.showingArchived(archived)}>{copy.lists.display.showingArchived(archived)}</span>
          </span>
          <IconButton
            label={copy.lists.display.hideArchived}
            icon={XIcon}
            tone="default"
            className="rounded-s-none! rounded-e-chip! text-faint"
            onClick={hideArchived}
          />
        </li>
      )}
    </ul>
  );
}
