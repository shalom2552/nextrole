import {
  type BlockTimes,
  blockType,
  copy,
  type DatedItem,
  type EntitySlug,
  formatClockRangeParts,
  formatDay,
  formatHour,
  formatLongDay,
  formatWeekdayOf,
  isBlockItem,
  minutesInDay,
  weekdayOf,
  zonedWall,
} from "@nextrole/shared";
import { type ComponentProps, Fragment, type CSSProperties, type KeyboardEvent, memo, type MouseEvent, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { FoldButton } from "../components/FoldButton";
import { entityLooks } from "../entities/look";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { usePaletteHex } from "../option-lists/colors";
import { colorStyle } from "../option-lists/OptionBadge";
import { useGridDrag } from "./grid-drag";
import { clickSpan, minutesAt, openingScroll, packAllDay, type Placed, placeTimed, spanTimes } from "./layout";

export interface CalendarProps {
  days: readonly string[];
  items: readonly DatedItem[];
  timeZone: string;
  today: string;
  hours: { from: number; to: number };
  snap: number;
  selected: string | null;
  draft: BlockTimes | null;
  busy: boolean;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem, opener: HTMLElement) => void;
  onDraft: (times: BlockTimes) => void;
  onPlace: (item: DatedItem, times: BlockTimes) => void;
  onLift: () => () => void;
  onDelete: (item: DatedItem) => boolean;
}

interface ItemParts {
  timeZone: string;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem, opener: HTMLElement) => void;
  onDelete: (item: DatedItem) => boolean;
  hexOf: (id: string | null) => string | undefined;
}

const shortest = 30;
const foldRows = 3;
const hourMarks = Array.from({ length: 23 }, (_, index) => index + 1);
const percent = (minutes: number) => `${(minutes / minutesInDay) * 100}%`;
const noPieces: readonly Placed[] = [];

const itemLook = "overflow-hidden rounded-item border bg-card text-start text-foreground data-selected:ring-2 data-selected:ring-ring data-dragged:opacity-idle";
const timeLook = "w-full text-calendar-time text-muted-foreground";

const dayName = (day: string, today: string) => {
  const name = formatLongDay(day);
  return day === today ? copy.calendar.todayName(name) : name;
};

const marked = (id: string, selected: string | null, held: string | null) => id === selected || id === held;

const inColumn = (pieces: readonly Placed[], id: string | null) => (id !== null && pieces.some(({ item }) => item.id === id) ? id : null);

const samePiece = (a: Placed, b: Placed | undefined) =>
  b !== undefined && a.item === b.item && a.span.top === b.span.top && a.span.bottom === b.span.bottom && a.lane === b.lane && a.lanes === b.lanes && a.continues === b.continues && a.ends === b.ends;

const samePieces = (a: readonly Placed[], b: readonly Placed[]) => a === b || (a.length === b.length && a.every((piece, index) => samePiece(piece, b[index])));

export function Calendar({ days, items, timeZone, today, hours, snap, selected, draft, busy, labelOf, onOpen, onDraft, onPlace, onLift, onDelete }: CalendarProps) {
  const hexOf = usePaletteHex();
  const timed = useMemo(() => placeTimed(items, days, timeZone, shortest), [items, days, timeZone]);
  const folded = useMemo(() => packAllDay(items, days, foldRows), [items, days]);
  const [unfolded, setUnfolded] = useState(false);
  const whole = useMemo(() => (unfolded ? packAllDay(items, days, Number.POSITIVE_INFINITY) : null), [unfolded, items, days]);
  const allDay = whole ?? folded;
  const folds = [...folded.folded.values()].some((hidden) => hidden > 0);
  const allDayRow = useId();
  const [held, setHeld] = useState<string | null>(null);
  const parts = useMemo<ItemParts>(() => ({ timeZone, labelOf, onOpen, onDelete, hexOf }), [timeZone, labelOf, onOpen, onDelete, hexOf]);
  const drafted = useMemo(
    () => (draft ? placeTimed([{ type: blockType.slug, id: "", title: "", field: "", day: "", at: draft.start, end: draft.end, color: null }], days, timeZone, shortest) : null),
    [draft, days, timeZone],
  );
  const first = days[0] ?? today;
  const style = { "--calendar-days": days.length, "--calendar-hours-shown": Math.max(1, (hours.to - hours.from) / 60), "--calendar-shortest": shortest } as CSSProperties;
  const allDayBox = useRef<HTMLDivElement>(null);
  const allDayHeight = useRef(0);
  useLayoutEffect(() => {
    const box = allDayBox.current;
    if (!box) return;
    if (busy) {
      box.style.minHeight = `${allDayHeight.current}px`;
      return;
    }
    box.style.minHeight = "";
    allDayHeight.current = box.offsetHeight;
  });

  return (
    <section
      data-slot="calendar"
      aria-label={copy.calendar.weekOf(formatDay(first, { month: "short", day: "numeric" }))}
      aria-busy={busy}
      style={style}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <div data-slot="calendar-head" className="shrink-0 border-b">
        <div className="grid grid-cols-(--calendar-columns)">
          <div className="relative z-10 bg-background" />
          {days.map((day) => (
            <DayHead key={day} day={day} today={day === today} />
          ))}
        </div>
        <div ref={allDayBox} id={allDayRow} className="grid grid-cols-(--calendar-columns)">
          <div className="relative z-10 flex items-start justify-center bg-background py-calendar-cell">
            {busy && (
              <span role="status" className="sr-only">
                {copy.common.loadingLabel}
              </span>
            )}
            {(folds || unfolded) && (
              <FoldButton open={unfolded} controls={allDayRow} onClick={() => setUnfolded((open) => !open)} className="ms-0 h-chip px-0">
                <span className="sr-only">{unfolded ? copy.calendar.showLess : copy.calendar.showAll}</span>
              </FoldButton>
            )}
          </div>
          {days.map((day) => (
            <AllDayCell
              key={day}
              name={copy.calendar.allDayOf(dayName(day, today))}
              items={allDay.shown.get(day) ?? []}
              hidden={allDay.folded.get(day) ?? 0}
              busy={busy}
              selected={selected}
              held={held}
              parts={parts}
            />
          ))}
        </div>
      </div>
      <WeekGrid
        days={days}
        today={today}
        from={hours.from}
        to={hours.to}
        snap={snap}
        busy={busy}
        timed={timed}
        drafted={drafted}
        selected={selected}
        held={held}
        parts={parts}
        onDraft={onDraft}
        onPlace={onPlace}
        onLift={onLift}
        onHeld={setHeld}
      />
    </section>
  );
}

function DayHead({ day, today }: { day: string; today: boolean }) {
  const weekday = weekdayOf(day);
  return (
    <div
      aria-hidden
      data-slide=""
      data-today={today ? "" : undefined}
      className="flex h-calendar-day-head min-w-0 items-center justify-center gap-calendar-day-head-gap border-l md:justify-start md:px-calendar-day-head-x"
    >
      <span className="text-calendar-weekday text-muted-foreground uppercase">
        <span className="md:hidden">{formatWeekdayOf(weekday, "narrow")}</span>
        <span className="max-md:hidden">{formatWeekdayOf(weekday, "short")}</span>
      </span>
      <span className={cn("grid size-calendar-today shrink-0 place-items-center rounded-full text-calendar-date", today && "bg-primary text-primary-foreground")}>
        {formatDay(day, { day: "numeric" })}
      </span>
    </div>
  );
}

interface AllDayCellProps {
  name: string;
  items: readonly DatedItem[];
  hidden: number;
  busy: boolean;
  selected: string | null;
  held: string | null;
  parts: ItemParts;
}

function AllDayCell({ name, items, hidden, busy, selected, held, parts }: AllDayCellProps) {
  return (
    <fieldset aria-label={name} data-slide="" className="flex min-w-0 flex-col gap-calendar-chips border-l px-calendar-cell py-calendar-cell">
      {busy && <Skeleton aria-hidden className="h-chip w-full shrink-0 rounded-item" />}
      {items.map((item) => (
        <ItemButton
          key={`${item.type}:${item.id}:${item.field}`}
          item={item}
          selected={marked(item.id, selected, held)}
          parts={parts}
          data-slot="calendar-chip"
          className="flex h-chip w-full shrink-0 items-center gap-calendar-chip px-calendar-item-x text-calendar-chip"
        >
          <ChipText item={item} />
        </ItemButton>
      ))}
      {hidden > 0 && (
        <span className="truncate px-calendar-item-x text-calendar-time text-muted-foreground">
          <span className="max-md:hidden">{copy.calendar.more(hidden)}</span>
          <span className="md:hidden">{copy.calendar.moreShort(hidden)}</span>
        </span>
      )}
    </fieldset>
  );
}

interface WeekGridProps {
  days: readonly string[];
  today: string;
  from: number;
  to: number;
  snap: number;
  busy: boolean;
  timed: ReadonlyMap<string, Placed[]>;
  drafted: ReadonlyMap<string, Placed[]> | null;
  selected: string | null;
  held: string | null;
  parts: ItemParts;
  onDraft: (times: BlockTimes) => void;
  onPlace: (item: DatedItem, times: BlockTimes) => void;
  onLift: () => () => void;
  onHeld: (id: string | null) => void;
}

const WeekGrid = memo(function WeekGrid({ days, today, from, to, snap, busy, timed, drafted, selected, held, parts, onDraft, onPlace, onLift, onHeld }: WeekGridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const dragParts = useMemo(() => ({ grid, scroller, ghost, said }), []);
  useGridDrag(dragParts, { days, snap, timeZone: parts.timeZone, timed, drafted, held, onDraft, onPlace, onLift, onHeld });
  const quiet = useMemo(() => ({ "--calendar-quiet-from": percent(from), "--calendar-quiet-to": percent(to) }) as CSSProperties, [from, to]);
  const top = useRef(from);
  const opening = useRef(true);
  useLayoutEffect(() => {
    const box = scroller.current;
    const body = grid.current;
    if (!box || !body) return;
    let height = body.offsetHeight;
    let set = -1;
    const keep = () => {
      const label = body.querySelector("[data-slot=calendar-hour]");
      const above = label ? height / 24 - (label.getBoundingClientRect().top - body.getBoundingClientRect().top) : 0;
      set = opening.current ? openingScroll(top.current, height, above) : Math.floor((top.current / minutesInDay) * height);
      box.scrollTop = set;
    };
    const note = () => {
      if (height <= 0 || Math.abs(box.scrollTop - set) < 1) return;
      opening.current = false;
      top.current = (box.scrollTop / height) * minutesInDay;
    };
    keep();
    const observer = new ResizeObserver(([entry]) => {
      const next = entry?.borderBoxSize[0]?.blockSize ?? body.offsetHeight;
      if (next === height) return;
      height = next;
      keep();
    });
    observer.observe(body);
    box.addEventListener("scroll", note, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", note);
    };
  }, []);

  function onSlot(event: MouseEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null;
    const day = target?.closest("button") ? undefined : target?.closest<HTMLElement>("fieldset[data-day]")?.dataset.day;
    const body = grid.current;
    if (!day || !body) return;
    const rect = body.getBoundingClientRect();
    onDraft(spanTimes(clickSpan(day, minutesAt(event.clientY - rect.top, rect.height / 24), snap), parts.timeZone));
  }

  return (
    <div ref={scroller} data-slot="calendar-scroller" className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: New Block in the toolbar is the keyboard's way to the same draft. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a click on an empty slot starts a draft there; New Block does it by keyboard. */}
      <div ref={grid} data-slot="calendar-grid" style={quiet} className="relative grid grid-cols-(--calendar-columns) select-none [-webkit-touch-callout:none]" onClick={onSlot}>
        <div aria-hidden data-slot="calendar-gutter" className="relative z-10">
          {hourMarks.map((hour) => (
            <span
              key={hour}
              data-slot="calendar-hour"
              data-quiet={hour * 60 < from || hour * 60 > to ? "" : undefined}
              style={{ top: percent(hour * 60) }}
              className="absolute end-calendar-hour-x -translate-y-1/2 text-calendar-hour whitespace-nowrap text-muted-foreground data-quiet:text-faint"
            >
              {formatHour(hour)}
            </span>
          ))}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 col-[2/-1]">
          {hourMarks.map((hour) => (
            <div key={hour} style={{ top: percent(hour * 60) }} className="absolute inset-x-0 border-t" />
          ))}
        </div>
        {days.map((day) => {
          const placed = timed.get(day) ?? noPieces;
          return (
            <DayColumn
              key={day}
              day={day}
              today={day === today}
              placed={placed}
              draft={drafted?.get(day) ?? noPieces}
              selected={inColumn(placed, selected)}
              held={inColumn(placed, held)}
              parts={parts}
            />
          );
        })}
        {busy && (
          <div aria-hidden data-slot="calendar-loading" className="pointer-events-none absolute inset-0 col-[2/-1]">
            {days.map((day) => (
              <div key={day} className="min-w-0">
                <Skeleton className="rounded-item" />
              </div>
            ))}
          </div>
        )}
        {days.includes(today) && <NowLine column={days.indexOf(today) + 2} timeZone={parts.timeZone} />}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-20 col-[2/-1] contain-strict data-dragging:pointer-events-auto data-[dragging=move]:cursor-grabbing data-[dragging=new]:cursor-ns-resize data-[dragging=resize]:cursor-ns-resize"
        >
          <div
            ref={ghost}
            hidden
            data-slot="calendar-ghost"
            data-tint=""
            className={cn(
              itemLook,
              "absolute top-0 left-0 flex flex-col px-calendar-item-x py-calendar-item-y text-calendar-title data-[kind=block]:shadow-lg data-[kind=new]:border-dashed data-[kind=new]:border-ring",
            )}
          >
            <span data-slot="calendar-ghost-title" className="w-full truncate max-md:text-clip" />
            <span data-slot="calendar-item-time" className={timeLook} />
          </div>
        </div>
      </div>
      <p ref={said} aria-live="polite" className="sr-only" />
    </div>
  );
});

const spanStyle = ({ span, lane, lanes }: Omit<Placed, "item">) =>
  ({ top: percent(span.top), height: `calc(${percent(span.bottom - span.top)} - var(--spacing-hairline))`, "--item-lane": lane, "--item-lanes": lanes }) as CSSProperties;

interface DayColumnProps {
  day: string;
  today: boolean;
  placed: readonly Placed[];
  draft: readonly Placed[];
  selected: string | null;
  held: string | null;
  parts: ItemParts;
}

const sameColumn = (a: DayColumnProps, b: DayColumnProps) =>
  a.day === b.day && a.today === b.today && a.selected === b.selected && a.held === b.held && a.parts === b.parts && samePieces(a.placed, b.placed) && samePieces(a.draft, b.draft);

const DayColumn = memo(function DayColumn({ day, today, placed, draft, selected, held, parts }: DayColumnProps) {
  return (
    <fieldset aria-label={dayName(day, today ? day : "")} data-day={day} data-slide="" className="relative min-w-0 overflow-x-clip border-l">
      {placed.map(({ item, ...place }) => {
        const ends = isBlockItem(item) && place.ends;
        const chosen = marked(item.id, selected, held);
        return (
          <Fragment key={`${item.type}:${item.id}:${item.field}`}>
            <ItemButton
              item={item}
              selected={chosen}
              parts={parts}
              data-slot="calendar-item"
              data-continues={place.continues ? "" : undefined}
              data-ends={ends ? "" : undefined}
              style={spanStyle(place)}
              className={cn("absolute flex flex-col py-calendar-item-y", item.end === null ? "flex-row items-center gap-calendar-chip text-calendar-chip" : "text-calendar-title")}
            >
              {item.end === null ? (
                <ChipText item={item} />
              ) : (
                <>
                  <span className="w-full truncate max-md:text-clip">{item.title}</span>
                  <span data-slot="calendar-item-time" className={timeLook}>
                    {item.at && <ClockRange start={item.at} end={item.end} timeZone={parts.timeZone} />}
                  </span>
                </>
              )}
            </ItemButton>
            {ends && chosen && (
              <span
                aria-hidden
                data-slot="calendar-handle"
                data-item-id={item.id}
                style={{ ...spanStyle(place), top: percent(place.span.bottom), height: undefined }}
                className="absolute z-10 pointer-fine:hidden"
              />
            )}
          </Fragment>
        );
      })}
      {draft.map((piece) => (
        <div
          key={piece.span.top}
          aria-hidden
          data-slot="calendar-draft"
          data-tint=""
          style={{ ...colorStyle(undefined), ...spanStyle(piece) }}
          className={cn(itemLook, "pointer-events-none absolute z-10 flex flex-col border-dashed border-ring py-calendar-item-y text-calendar-title")}
        >
          <span className="w-full truncate max-md:text-clip">{copy.records.page.new(copy.terms.block)}</span>
          <span data-slot="calendar-item-time" className={timeLook}>
            {piece.item.at && piece.item.end && <ClockRange start={piece.item.at} end={piece.item.end} timeZone={parts.timeZone} />}
          </span>
        </div>
      ))}
    </fieldset>
  );
}, sameColumn);

export function itemAfter(button: HTMLElement): HTMLElement | undefined {
  const others = [...(button.closest("[data-slot=calendar]")?.querySelectorAll<HTMLElement>("button[data-item-id]") ?? [])].filter((other) => other.dataset.itemId !== button.dataset.itemId);
  return others.find((other) => button.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) ?? others.at(-1);
}

type ItemButtonProps = Omit<ComponentProps<"button">, "type" | "onClick"> & { item: DatedItem; selected: boolean; parts: ItemParts };

function ItemButton({ item, selected, parts, className, style, ...props }: ItemButtonProps) {
  const hex = parts.hexOf(item.color);
  const tinted = hex !== undefined || item.end !== null;
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if ((event.key !== "Delete" && event.key !== "Backspace") || event.altKey || event.ctrlKey || event.metaKey) return;
    const after = itemAfter(event.currentTarget);
    if (!parts.onDelete(item)) return;
    event.preventDefault();
    after?.focus();
  }
  return (
    <button
      type="button"
      data-item-type={item.type}
      data-item-id={item.id}
      data-selected={selected ? "true" : undefined}
      data-tint={tinted ? "" : undefined}
      aria-label={parts.labelOf(item)}
      title={item.title}
      style={tinted ? { ...colorStyle(hex), ...style } : style}
      onClick={(event) => parts.onOpen(item, event.currentTarget)}
      onKeyDown={onKeyDown}
      className={cn(itemLook, "hover:border-rule-strong hover:[--tint-edge:var(--rule-strong)]", className)}
      {...props}
    />
  );
}

const clockPart = "inline-block max-w-full truncate align-top max-md:text-clip";

function ClockRange({ start, end, timeZone }: { start: string; end: string; timeZone: string }) {
  const [from, rest] = formatClockRangeParts(start, end, timeZone);
  const gap = /^\s*/.exec(rest)?.[0] ?? "";
  return (
    <>
      <span className={clockPart}>{from}</span>
      {gap}
      {rest !== "" && <span className={clockPart}>{rest.slice(gap.length)}</span>}
    </>
  );
}

function ChipText({ item }: { item: DatedItem }) {
  const Icon = entityLooks[item.type as EntitySlug]?.icon;
  return (
    <>
      {Icon && <Icon aria-hidden className="size-icon shrink-0 text-muted-foreground max-md:hidden" />}
      <span className="min-w-0 truncate max-md:text-clip">{item.title}</span>
    </>
  );
}

function NowLine({ column, timeZone }: { column: number; timeZone: string }) {
  const now = useMinuteClock();
  const { minutes } = zonedWall(now.toISOString(), timeZone);
  return (
    <div aria-hidden data-slot="calendar-now" data-slide="" style={{ top: percent(minutes), gridColumn: `${column} / span 1` }} className="pointer-events-none absolute inset-x-0 z-10">
      <div className="flex h-calendar-now-line -translate-y-1/2 items-center bg-now-line">
        <span className="-ms-calendar-now-dot-x size-calendar-now-dot shrink-0 rounded-full bg-now-line" />
      </div>
    </div>
  );
}
