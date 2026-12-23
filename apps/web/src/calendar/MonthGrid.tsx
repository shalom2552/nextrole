import { blockType, type BlockTimes, copy, taskType, type DatedItem, formatDay, formatShortClock, formatWeekdayOf, monthStart, weekDays, weekdayOf } from "@nextrole/shared";
import { type CSSProperties, memo, type RefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PlusIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ActionsMenu } from "../components/Actions";
import { IconButton } from "../components/IconButton";
import { entityLooks } from "../entities/look";
import { usePaletteHex } from "../option-lists/colors";
import { ColorDot } from "../option-lists/OptionBadge";
import type { CalendarHead, WeekItems } from "./Calendar";
import { ChipText, ChipTitle, dayName, ItemButton, type ItemParts, Pane, pressLook, type Slot } from "./item-parts";
import { cellPick, itemKey, monthCells, pieceKey } from "./layout";
import { useMonthDrag } from "./month-drag";
import { monthTitle } from "./views";

export interface MonthProps extends WeekItems {
  previous?: WeekItems | null | undefined;
  next?: WeekItems | null | undefined;
  timeZone: string;
  today: string;
  selected: string | null;
  placed?: string | null | undefined;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem, opener: HTMLElement) => void;
  onDelete?: ((item: DatedItem) => boolean) | undefined;
  head?: CalendarHead | undefined;
  canMove?: ((item: DatedItem) => boolean) | undefined;
  onPlace?: ((item: DatedItem, times: BlockTimes) => Promise<boolean> | undefined) | undefined;
  onMoveDay?: ((item: DatedItem, day: string) => Promise<boolean> | undefined) | undefined;
  onLift?: (() => () => void) | undefined;
  add?: MonthAdd | undefined;
}

export type MonthAdd =
  | {
      block: (day: string) => void;
      task?: ((day: string, opener: HTMLElement) => void) | undefined;
      direct?: undefined;
    }
  | {
      direct: (day: string, opener: HTMLElement) => void;
      block?: undefined;
      task?: undefined;
    };

const phoneDots = 3;
const noItems: readonly DatedItem[] = [];
const noDelete = () => false;
const noopLift = () => () => {};
const monthOf = (days: readonly string[]) => monthStart(days[Math.floor(days.length / 2)] ?? "");

const noRows: readonly number[] = [0, 0, 0];
const steps: readonly Slot[] = [-1, 0, 1];
const pitchOf = (element: HTMLElement | null) => (element ? Number.parseFloat(getComputedStyle(element).getPropertyValue("--calendar-month-pitch")) : 0);

function useRows(section: RefObject<HTMLElement | null>, weekCounts: readonly (number | null)[]) {
  const [rows, setRows] = useState(noRows);
  const key = weekCounts.map((count) => count ?? 0).join(":");
  // biome-ignore lint/correctness/useExhaustiveDependencies: week counts change cell heights while the section keeps its size.
  useLayoutEffect(() => {
    const box = section.current;
    if (!box) return;
    const measure = () => {
      const pane0 = box.querySelector<HTMLElement>("[data-step='0']");
      const cell0 = pane0?.querySelector<HTMLElement>("[data-slot=calendar-month-cell]");
      const items0 = pane0?.querySelector<HTMLElement>("[data-slot=calendar-month-items]");
      const pitch = pitchOf(items0 ?? null);
      const gridH = pane0?.clientHeight ?? 0;
      const next =
        cell0 && items0 && pitch > 0 && gridH > 0
          ? (() => {
              const chrome = cell0.clientHeight - items0.clientHeight;
              return weekCounts.map((weeks) => (weeks ? Math.max(1, Math.floor((gridH / weeks - chrome) / pitch)) : 0));
            })()
          : steps.map((step) => {
              const items = box.querySelector<HTMLElement>(`[data-step='${step}'] [data-slot=calendar-month-items]`);
              const p = pitchOf(items);
              return items && p > 0 ? Math.max(1, Math.floor(items.clientHeight / p)) : 0;
            });
      setRows((was) => (was.every((each, index) => each === next[index]) ? was : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [section, key]);
  return rows;
}

interface MonthPane {
  step: Slot;
  month: string;
  days: readonly string[];
  busy: boolean;
  cells: ReadonlyMap<string, DatedItem[]>;
}

function useLatest<Args extends unknown[], Result>(call: ((...args: Args) => Result) | undefined) {
  const latest = useRef(call);
  useLayoutEffect(() => {
    latest.current = call;
  });
  const given = call !== undefined;
  return useMemo(() => (given ? (...args: Args) => latest.current?.(...args) : undefined), [given]);
}

function usePane(step: Slot, read: WeekItems | null | undefined, timeZone: string): MonthPane | null {
  const days = read?.days;
  const items = read?.items ?? noItems;
  const busy = read?.busy ?? false;
  const cells = useMemo(() => monthCells(items, days ?? [], timeZone), [items, days, timeZone]);
  return useMemo(() => (days ? { step, month: monthOf(days), days, busy, cells } : null), [step, days, busy, cells]);
}

export function MonthGrid({
  days,
  items,
  busy,
  previous,
  next,
  timeZone,
  today,
  selected,
  placed = null,
  labelOf,
  onOpen,
  onDelete = noDelete,
  head,
  canMove,
  onPlace,
  onMoveDay,
  onLift,
  add,
}: MonthProps) {
  const hexOf = usePaletteHex();
  const section = useRef<HTMLElement>(null);
  const current = useMemo(() => ({ days, items, busy }), [days, items, busy]);
  const shown = usePane(0, current, timeZone) as MonthPane;
  const before = usePane(-1, previous, timeZone);
  const after = usePane(1, next, timeZone);
  const panes = [before, shown, after].filter((pane) => pane !== null);
  const weekCounts = [before, shown, after].map((pane) => (pane ? pane.days.length / weekDays : null));
  const rows = useRows(section, weekCounts);
  const open = useLatest(onOpen);
  const remove = useLatest(onDelete);
  const parts = useMemo<ItemParts>(
    () => ({ timeZone, labelOf, onOpen: (item, opener) => open?.(item, opener), onDelete: (item) => remove?.(item) === true, hexOf }),
    [timeZone, labelOf, open, remove, hexOf],
  );
  const dots = head?.look === "counts";
  const openDay = useLatest(head?.openDay ?? (head ? (day: string, opener: HTMLElement) => head.openMore(day, opener, false) : undefined));
  const [adding, setAdding] = useState<Adding | null>(null);
  const directAdd = add?.direct;
  const openAdd = useCallback(
    (day: string, name: string, anchor: HTMLElement) => {
      if (directAdd) directAdd(day, anchor);
      else setAdding({ day, name, anchor, open: true });
    },
    [directAdd],
  );
  const onAdd = add ? openAdd : undefined;
  const ghost = useRef<HTMLDivElement>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const dragParts = useMemo(() => ({ root: section, ghost, said }), []);
  const dayLabel = useCallback((day: string) => dayName(day, today), [today]);
  const moves = !dots && (onPlace !== undefined || onMoveDay !== undefined);
  useMonthDrag(dragParts, moves ? { cells: shown.cells, timeZone, dayLabel, canMove, onPlace, onMoveDay, onLift: onLift ?? noopLift } : null);

  return (
    <section
      ref={section}
      data-slot="calendar"
      data-month=""
      aria-label={monthTitle(shown.month)}
      aria-busy={busy}
      style={{ "--calendar-days": weekDays } as CSSProperties}
      className="flex min-h-0 min-w-0 flex-1 flex-col data-dragging:cursor-grabbing"
    >
      {busy && (
        <span role="status" className="sr-only">
          {copy.common.loadingLabel}
        </span>
      )}
      <div aria-hidden data-slot="calendar-month-head" className="grid shrink-0 grid-cols-(--calendar-week) border-b">
        {days.slice(0, weekDays).map((day) => (
          <span key={day} className="truncate px-calendar-cell py-calendar-date-y md:ps-calendar-month-x text-calendar-weekday text-muted-foreground max-md:text-center">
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
                  <MonthCell
                    key={day}
                    {...cell}
                    rows={rows[pane.step + 1] ?? 0}
                    selected={pane.step === 0 ? inCell(cell.items, selected) : null}
                    placed={pane.step === 0 ? inCell(cell.items, placed) : null}
                    parts={parts}
                    onPick={openDay}
                    onAdd={onAdd}
                    addOpen={adding?.open === true && adding.day === day}
                    hasMenu={add !== undefined && add.direct === undefined}
                  />
                );
              })}
            </Pane>
          ))}
        </div>
      </div>
      {add && !add.direct && adding && <AddMenu adding={adding} add={add} onOpenChange={(open) => setAdding({ ...adding, open })} />}
      {moves && (
        <>
          {createPortal(<div ref={ghost} hidden aria-hidden inert data-slot="calendar-month-ghost" className="pointer-events-none fixed top-0 left-0 z-50 rounded-item shadow-lg" />, document.body)}
          <p ref={said} aria-live="polite" className="sr-only" />
        </>
      )}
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

const cellLook =
  "group/cell flex min-h-0 min-w-0 flex-col gap-calendar-rows overflow-hidden border-b border-l bg-background p-calendar-cell data-outside:bg-calendar-outside data-drop:ring-2 data-drop:ring-ring data-drop:ring-inset";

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

interface Adding {
  day: string;
  name: string;
  anchor: HTMLElement;
  open: boolean;
}

function AddMenu({ adding, add, onOpenChange }: { adding: Adding; add: Extract<MonthAdd, { block: (day: string) => void }>; onOpenChange: (open: boolean) => void }) {
  const { day, name, anchor, open } = adding;
  const { block, task } = add;
  const label = copy.calendar.addOn(name);
  const actions = [
    { label: copy.records.page.new(copy.terms.block), icon: entityLooks[blockType.slug].icon, onClick: () => block(day) },
    ...(task ? [{ label: copy.records.tasks.add, icon: entityLooks[taskType.slug].icon, afterClose: (opener: HTMLElement) => task(day, opener) }] : []),
  ];
  return <ActionsMenu actions={actions} label={label} short={label} open={open} onOpenChange={onOpenChange} opener={() => anchor} at={{ anchor }} />;
}

function CellAdd({ day, name, open, hasMenu, onAdd }: { day: string; name: string; open: boolean; hasMenu: boolean; onAdd: (day: string, name: string, anchor: HTMLElement) => void }) {
  const label = copy.calendar.addOn(name);
  return (
    <span className="-m-calendar-chips flex shrink-0 pointer-fine:opacity-0 pointer-fine:group-hover/cell:opacity-100 pointer-fine:focus-within:opacity-100 pointer-fine:has-aria-expanded:opacity-100">
      <IconButton
        label={label}
        icon={PlusIcon}
        data-day={day}
        aria-haspopup={hasMenu ? "menu" : undefined}
        aria-expanded={hasMenu ? open : undefined}
        onClick={(event) => onAdd(day, name, event.currentTarget)}
      />
    </span>
  );
}

const inCell = (items: readonly DatedItem[], key: string | null) => (key !== null && items.some((item) => pieceKey(item) === key) ? key : null);

interface MonthCellProps extends CellProps {
  rows: number;
  selected: string | null;
  placed: string | null;
  parts: ItemParts;
  onAdd: ((day: string, name: string, anchor: HTMLElement) => void) | undefined;
  addOpen: boolean;
  hasMenu: boolean;
}

const MonthCell = memo(function MonthCell({ day, name, today, outside, items, busy, rows, selected, placed, parts, onPick, onAdd, addOpen, hasMenu }: MonthCellProps) {
  const kept = useMemo(() => new Set([selected, placed].filter((key) => key !== null)), [selected, placed]);
  const { shown, more } = cellPick(items, rows, kept);
  return (
    <fieldset aria-label={name} data-slot="calendar-month-cell" data-day={day} data-today={today ? "" : undefined} data-outside={outside ? "" : undefined} className={cellLook}>
      <div className="flex shrink-0 items-center justify-between">
        <button
          type="button"
          data-slot="calendar-month-date"
          data-day={day}
          aria-label={name}
          onClick={(event) => onPick?.(day, event.currentTarget)}
          className={cn("-m-calendar-chips rounded-full p-calendar-chips", pressLook)}
        >
          <DateMark day={day} today={today} outside={outside} />
        </button>
        {onAdd && <CellAdd day={day} name={name} open={addOpen} hasMenu={hasMenu} onAdd={onAdd} />}
      </div>
      <div data-slot="calendar-month-items" className="flex min-h-0 flex-1 flex-col gap-calendar-rows">
        {busy ? (
          <Skeleton aria-hidden className="h-calendar-task w-full shrink-0 rounded-item" />
        ) : (
          <>
            {shown.map((item) => (
              <MonthChip key={itemKey(item)} item={item} selected={pieceKey(item) === selected} parts={parts} />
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
});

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
          <ChipTitle item={item} />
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
            <ColorDot key={itemKey(item)} hex={hexOf(item.color)} className="size-option-dot" />
          ))}
          {rest > 0 && <span className="text-calendar-weekday text-muted-foreground tabular-nums">{copy.calendar.linkedMore(rest)}</span>}
        </span>
      )}
    </button>
  );
}
