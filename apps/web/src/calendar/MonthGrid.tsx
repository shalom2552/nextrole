import { copy, type DatedItem, formatDay, formatShortClock, formatWeekdayOf, monthStart, weekDays, weekdayOf } from "@nextrole/shared";
import { type CSSProperties, type RefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { usePaletteHex } from "../option-lists/colors";
import { ColorDot } from "../option-lists/OptionBadge";
import type { CalendarHead, WeekItems } from "./Calendar";
import { ChipText, dayName, ItemButton, type ItemParts, Pane, pressLook, type Slot } from "./item-parts";
import { cellFit, monthCells, pieceKey } from "./layout";

export interface MonthProps extends WeekItems {
  previous?: WeekItems | null | undefined;
  next?: WeekItems | null | undefined;
  timeZone: string;
  today: string;
  selected: string | null;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem, opener: HTMLElement) => void;
  onDelete?: ((item: DatedItem) => boolean) | undefined;
  head?: CalendarHead | undefined;
}

const phoneDots = 3;
const noItems: readonly DatedItem[] = [];
const noDelete = () => false;
const monthOf = (days: readonly string[]) => monthStart(days[Math.floor(days.length / 2)] ?? "");
export const monthTitle = (month: string) => formatDay(month, { month: "long", year: "numeric" });

function useRows(section: RefObject<HTMLElement | null>, weeks: number) {
  const [rows, setRows] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new week count changes the cell height while the section keeps its size.
  useLayoutEffect(() => {
    const box = section.current;
    if (!box) return;
    const measure = () => {
      const items = box.querySelector<HTMLElement>("[data-step='0'] [data-slot=calendar-month-items]");
      const pitch = items ? Number.parseFloat(getComputedStyle(items).getPropertyValue("--calendar-month-pitch")) : 0;
      setRows(items && pitch > 0 ? Math.max(1, Math.floor(items.clientHeight / pitch)) : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [section, weeks]);
  return rows;
}

interface MonthPane {
  step: Slot;
  month: string;
  days: readonly string[];
  busy: boolean;
  cells: ReadonlyMap<string, DatedItem[]>;
}

function usePane(step: Slot, read: WeekItems | null | undefined, timeZone: string): MonthPane | null {
  const days = read?.days;
  const items = read?.items ?? noItems;
  const busy = read?.busy ?? false;
  const cells = useMemo(() => monthCells(items, days ?? [], timeZone), [items, days, timeZone]);
  return useMemo(() => (days ? { step, month: monthOf(days), days, busy, cells } : null), [step, days, busy, cells]);
}

export function MonthGrid({ days, items, busy, previous, next, timeZone, today, selected, labelOf, onOpen, onDelete = noDelete, head }: MonthProps) {
  const hexOf = usePaletteHex();
  const section = useRef<HTMLElement>(null);
  const current = useMemo(() => ({ days, items, busy }), [days, items, busy]);
  const shown = usePane(0, current, timeZone) as MonthPane;
  const before = usePane(-1, previous, timeZone);
  const after = usePane(1, next, timeZone);
  const panes = [before, shown, after].filter((pane) => pane !== null);
  const rows = useRows(section, days.length / weekDays);
  const parts = useMemo<ItemParts>(() => ({ timeZone, labelOf, onOpen, onDelete, hexOf }), [timeZone, labelOf, onOpen, onDelete, hexOf]);
  const dots = head?.look === "counts";
  const openDay = head?.openDay;

  return (
    <section
      ref={section}
      data-slot="calendar"
      data-month=""
      aria-label={monthTitle(shown.month)}
      aria-busy={busy}
      style={{ "--calendar-days": weekDays } as CSSProperties}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {busy && (
        <span role="status" className="sr-only">
          {copy.common.loadingLabel}
        </span>
      )}
      <div aria-hidden data-slot="calendar-month-head" className="grid shrink-0 grid-cols-(--calendar-week) border-b">
        {days.slice(0, weekDays).map((day) => (
          <span key={day} className="truncate px-calendar-cell py-calendar-date-y text-calendar-weekday text-muted-foreground max-md:text-center">
            <span className="md:hidden">{formatWeekdayOf(weekdayOf(day), "narrow")}</span>
            <span className="max-md:hidden">{formatWeekdayOf(weekdayOf(day), "short")}</span>
          </span>
        ))}
      </div>
      <div className="relative min-h-0 flex-1 overflow-clip">
        <div data-pager="" className="relative h-full">
          {panes.map((pane) => (
            <Pane
              key={pane.month}
              step={pane.step}
              fill
              style={{ "--calendar-month-rows": `repeat(${pane.days.length / weekDays}, minmax(var(--spacing-calendar-month-cell-min), 1fr))` } as CSSProperties}
              className="grid-rows-(--calendar-month-rows)"
            >
              {pane.days.map((day) => {
                const cell = {
                  day,
                  name: dayName(day, today),
                  today: day === today,
                  outside: !day.startsWith(pane.month.slice(0, 8)),
                  items: pane.cells.get(day) ?? noItems,
                  busy: pane.busy,
                };
                return dots ? (
                  <DotCell key={day} {...cell} hexOf={hexOf} onPick={openDay} />
                ) : (
                  <MonthCell key={day} {...cell} rows={rows} selected={pane.step === 0 ? selected : null} parts={parts} onPick={openDay} />
                );
              })}
            </Pane>
          ))}
        </div>
      </div>
    </section>
  );
}

interface CellProps {
  day: string;
  name: string;
  today: boolean;
  outside: boolean;
  items: readonly DatedItem[];
  busy: boolean;
  onPick: ((day: string, opener: HTMLElement) => void) | undefined;
}

const cellLook = "flex min-h-0 min-w-0 flex-col gap-calendar-rows overflow-hidden border-b border-l bg-background p-calendar-cell data-outside:bg-calendar-outside";

function DateMark({ day, today, outside }: { day: string; today: boolean; outside: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("grid size-calendar-today shrink-0 place-items-center rounded-full text-calendar-date tabular-nums", outside && "text-faint", today && "bg-primary text-primary-foreground")}
    >
      {formatDay(day, { day: "numeric" })}
    </span>
  );
}

function MonthCell({ day, name, today, outside, items, busy, rows, selected, parts, onPick }: CellProps & { rows: number; selected: string | null; parts: ItemParts }) {
  const { shown, more } = cellFit(items.length, rows);
  return (
    <fieldset aria-label={name} data-slot="calendar-month-cell" data-day={day} data-today={today ? "" : undefined} data-outside={outside ? "" : undefined} className={cellLook}>
      <button
        type="button"
        data-slot="calendar-month-date"
        data-day={day}
        aria-label={name}
        onClick={(event) => onPick?.(day, event.currentTarget)}
        className={cn("-m-calendar-chips self-start rounded-full p-calendar-chips", pressLook)}
      >
        <DateMark day={day} today={today} outside={outside} />
      </button>
      <div data-slot="calendar-month-items" className="flex min-h-0 flex-1 flex-col gap-calendar-rows">
        {busy ? (
          <Skeleton aria-hidden className="h-calendar-task w-full shrink-0 rounded-item" />
        ) : (
          <>
            {items.slice(0, shown).map((item) => (
              <MonthChip key={`${item.type}:${pieceKey(item)}:${item.field}`} item={item} selected={pieceKey(item) === selected} parts={parts} />
            ))}
            {more > 0 && (
              <button
                type="button"
                data-slot="calendar-more"
                data-day={day}
                onClick={(event) => onPick?.(day, event.currentTarget)}
                className={cn(
                  "relative flex h-calendar-task shrink-0 items-center self-start rounded-item px-calendar-chip-x text-calendar-chip text-muted-foreground tabular-nums hover:text-foreground",
                  pressLook,
                )}
              >
                {copy.calendar.moreShown(more)}
              </button>
            )}
          </>
        )}
      </div>
    </fieldset>
  );
}

function MonthChip({ item, selected, parts }: { item: DatedItem; selected: boolean; parts: ItemParts }) {
  return (
    <ItemButton
      item={item}
      selected={selected}
      parts={parts}
      data-slot="calendar-chip"
      className="relative flex h-calendar-task w-full min-w-0 shrink-0 items-center gap-calendar-chip overflow-visible border-0 px-calendar-chip-x text-calendar-chip"
    >
      {item.at === null ? (
        <ChipText item={item} />
      ) : (
        <>
          <span data-slot="calendar-chip-clock" className="shrink-0 text-muted-foreground tabular-nums">
            {formatShortClock(item.at, parts.timeZone)}
          </span>
          <span className={cn("min-w-0 truncate", item.done && "text-faint line-through")}>{item.title}</span>
        </>
      )}
    </ItemButton>
  );
}

function DotCell({ day, name, today, outside, items, busy, hexOf, onPick }: CellProps & { hexOf: (id: string | null) => string | undefined }) {
  const rest = items.length - phoneDots;
  return (
    <button
      type="button"
      data-slot="calendar-month-cell"
      data-day={day}
      data-today={today ? "" : undefined}
      data-outside={outside ? "" : undefined}
      aria-label={copy.calendar.dayItems(name, items.length)}
      onClick={(event) => onPick?.(day, event.currentTarget)}
      className={cn(cellLook, "items-center outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
    >
      <DateMark day={day} today={today} outside={outside} />
      {busy ? (
        <Skeleton aria-hidden className="h-option-dot w-full shrink-0 rounded-item" />
      ) : (
        <span aria-hidden className="flex max-w-full flex-wrap items-center justify-center gap-calendar-chips">
          {items.slice(0, phoneDots).map((item) => (
            <ColorDot key={`${item.type}:${pieceKey(item)}:${item.field}`} hex={hexOf(item.color)} className="size-option-dot" />
          ))}
          {rest > 0 && <span className="text-calendar-weekday text-muted-foreground tabular-nums">{`+${rest}`}</span>}
        </span>
      )}
    </button>
  );
}
