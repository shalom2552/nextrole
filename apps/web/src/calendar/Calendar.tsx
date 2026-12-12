import {
  type BlockTimes,
  blockType,
  copy,
  type DatedItem,
  type EntitySlug,
  formatClock,
  formatClockRangeParts,
  formatDay,
  formatHour,
  formatLongDay,
  formatWeekdayOf,
  isBlockItem,
  minutesInDay,
  type ResolvedEntityType,
  weekdayOf,
  zonedWall,
} from "@nextrole/shared";
import { type ComponentProps, Fragment, type CSSProperties, type KeyboardEvent, memo, type MouseEvent, type ReactNode, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { FoldButton } from "../components/FoldButton";
import { entityLooks } from "../entities/look";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { usePaletteHex } from "../option-lists/colors";
import { colorStyle } from "../option-lists/OptionBadge";
import { type GridDragOptions, type GridDragParts, useGridDrag } from "./grid-drag";
import { clickSpan, minutesAt, packAllDay, pieceKey, type Placed, placeTimed, spanTimes } from "./layout";

export interface WeekItems {
  days: readonly string[];
  items: readonly DatedItem[];
  more: Readonly<Record<string, number>>;
  busy: boolean;
  lead?: ((day: string) => ReactNode) | undefined;
}

export interface DayPress {
  label: (day: string) => string;
  press: (day: string, opener: HTMLElement) => void;
  opens?: (day: string) => boolean;
}

export interface CalendarEdits {
  snap: number;
  draft: BlockTimes | null;
  onDraft: (times: BlockTimes) => void;
  onPlace: (item: DatedItem, times: BlockTimes) => Promise<boolean> | undefined;
  onLift: () => () => void;
  onDelete: (item: DatedItem) => boolean;
}

export interface CalendarGlance {
  opens: number;
  scrolls: boolean;
  onEmpty: (day: string) => void;
}

interface CalendarView extends WeekItems {
  previous?: WeekItems | null;
  next?: WeekItems | null;
  timeZone: string;
  today: string;
  hours: { from: number; to: number };
  selected: string | null;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem, opener: HTMLElement) => void;
  onDay?: DayPress | undefined;
  chips?: boolean;
}

export type CalendarProps = CalendarView & ((CalendarEdits & { glance?: undefined }) | ({ [Key in keyof CalendarEdits]?: undefined } & { glance: CalendarGlance }));

interface GridEdits {
  snap: number;
  onDraft: (times: BlockTimes) => void;
  onPlace: (item: DatedItem, times: BlockTimes) => Promise<boolean> | undefined;
  onLift: () => () => void;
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
const hourLabels = Array.from({ length: 24 }, (_, index) => index);
const hourMarks = hourLabels.slice(1);
const percent = (minutes: number) => `${(minutes / minutesInDay) * 100}%`;
const noPieces: readonly Placed[] = [];

const itemLook = "overflow-hidden rounded-item border bg-card text-start text-foreground data-selected:ring-2 data-selected:ring-ring data-dragged:opacity-idle";
const timeLook = "w-full text-calendar-time text-muted-foreground";

function itemWhen(item: DatedItem, timeZone: string): string {
  const when = item.at === null ? copy.calendar.allDay : item.end === null ? formatClock(item.at, timeZone) : copy.calendar.timeRange(formatClock(item.at, timeZone), formatClock(item.end, timeZone));
  return item.done ? copy.calendar.done(when) : when;
}

export const itemLabel = (item: DatedItem, noun: string, timeZone: string) =>
  copy.calendar.itemName(item.title, noun, itemWhen(item, timeZone), item.occurrence !== undefined || item.rule !== undefined);

export function nounsOf(types: readonly ResolvedEntityType[]): (item: DatedItem) => string {
  const nouns = new Map(types.flatMap((type) => type.fields.map((field) => [`${type.slug}:${field.key}`, field.calendarNoun?.title.one ?? field.label] as const)));
  return (item) => nouns.get(`${item.type}:${item.field}`) ?? "";
}

export const dayName = (day: string, today: string) => {
  const name = formatLongDay(day);
  return day === today ? copy.calendar.todayName(name) : name;
};

const marked = (item: DatedItem, selected: string | null, held: string | null) => {
  const key = pieceKey(item);
  return key === selected || key === held;
};

const inColumn = (pieces: readonly Placed[], key: string | null) => (key !== null && pieces.some(({ item }) => pieceKey(item) === key) ? key : null);

const samePiece = (a: Placed, b: Placed | undefined) =>
  b !== undefined && a.item === b.item && a.span.top === b.span.top && a.span.bottom === b.span.bottom && a.lane === b.lane && a.lanes === b.lanes && a.continues === b.continues && a.ends === b.ends;

const samePieces = (a: readonly Placed[], b: readonly Placed[]) => a === b || (a.length === b.length && a.every((piece, index) => samePiece(piece, b[index])));

export const shownOnly = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => !element.closest("[inert]"));

const noDays: readonly string[] = [];
type AllDay = ReturnType<typeof packAllDay>;
type Slot = -1 | 0 | 1;
const noItems: readonly DatedItem[] = [];
const noMore: Readonly<Record<string, number>> = {};
const noDelete = () => false;

interface PlacedWeek {
  step: Slot;
  days: readonly string[];
  more: Readonly<Record<string, number>>;
  busy: boolean;
  lead: WeekItems["lead"];
  timed: ReadonlyMap<string, Placed[]>;
  allDay: AllDay;
  folded: AllDay;
}

function usePlaced(step: Slot, week: WeekItems | null | undefined, timeZone: string, unfolded: boolean): PlacedWeek | null {
  const days = week?.days ?? noDays;
  const items = week?.items ?? noItems;
  const more = week?.more ?? noMore;
  const timed = useMemo(() => placeTimed(items, days, timeZone, shortest), [items, days, timeZone]);
  const folded = useMemo(() => packAllDay(items, days, foldRows, timeZone), [items, days, timeZone]);
  const whole = useMemo(() => (unfolded ? packAllDay(items, days, Number.POSITIVE_INFINITY, timeZone) : null), [unfolded, items, days, timeZone]);
  const busy = week?.busy ?? false;
  const lead = week?.lead;
  const allDay = whole ?? folded;
  return useMemo(() => (week ? { step, days, more, busy, lead, timed, allDay, folded } : null), [week, step, days, more, busy, lead, timed, allDay, folded]);
}

function Pane({ step, fill = false, children }: { step: Slot; fill?: boolean; children: ReactNode }) {
  const beside = step !== 0;
  return (
    <div
      inert={beside}
      aria-hidden={beside || undefined}
      data-beside={beside ? "" : undefined}
      data-step={step}
      style={fill ? { translate: `${step * 100}%` } : undefined}
      className={cn(
        "grid grid-cols-(--calendar-week)",
        fill ? "absolute inset-0 contain-strict" : beside ? "absolute inset-y-0 w-full overflow-clip" : "relative",
        !fill && step === -1 && "right-full",
        !fill && step === 1 && "left-full",
      )}
    >
      {children}
    </div>
  );
}

export function Calendar({
  days,
  items,
  more,
  busy,
  previous,
  next,
  timeZone,
  today,
  hours,
  snap,
  selected,
  draft = null,
  labelOf,
  onOpen,
  onDraft,
  onPlace,
  onLift,
  onDelete = noDelete,
  lead,
  onDay,
  chips = true,
  glance,
}: CalendarProps) {
  const hexOf = usePaletteHex();
  const [unfolded, setUnfolded] = useState(false);
  const current = useMemo(() => ({ days, items, more, busy, lead }), [days, items, more, busy, lead]);
  const shown = usePlaced(0, current, timeZone, unfolded) as PlacedWeek;
  const before = usePlaced(-1, previous, timeZone, unfolded);
  const after = usePlaced(1, next, timeZone, unfolded);
  const weeks = useMemo(() => [before, shown, after].filter((week) => week !== null), [before, shown, after]);
  const { timed, folded } = shown;
  const folds = chips && [...folded.folded.values()].some((hidden) => hidden > 0);
  const allDayRow = useId();
  const [held, setHeld] = useState<string | null>(null);
  const parts = useMemo<ItemParts>(() => ({ timeZone, labelOf, onOpen, onDelete, hexOf }), [timeZone, labelOf, onOpen, onDelete, hexOf]);
  const edits = useMemo<GridEdits | null>(
    () => (snap === undefined || onDraft === undefined || onPlace === undefined || onLift === undefined ? null : { snap, onDraft, onPlace, onLift }),
    [snap, onDraft, onPlace, onLift],
  );
  const drafted = useMemo(
    () => (draft ? placeTimed([{ type: blockType.slug, id: "", title: "", field: "", day: "", at: draft.start, end: draft.end, color: null }], days, timeZone, shortest) : null),
    [draft, days, timeZone],
  );
  const first = days[0] ?? today;
  const oneDay = days.length === 1;
  const shape: CellShape = !oneDay ? "column" : chips ? "line" : "row";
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
      aria-label={days.length === 1 ? dayName(first, today) : copy.calendar.weekOf(formatDay(first, { month: "short", day: "numeric" }))}
      aria-busy={busy}
      data-one-day={oneDay ? "" : undefined}
      data-glance={glance ? "" : undefined}
      style={style}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {!glance && (
        <>
          <div data-slot="calendar-head" className="shrink-0">
            {!oneDay && (
              <div className="grid grid-cols-(--calendar-columns)">
                <div className="relative z-10 bg-background" />
                <div className="min-w-0 overflow-x-clip">
                  <div data-pager="" className="relative">
                    {weeks.map((week) => (
                      <Pane key={week.days[0]} step={week.step}>
                        {week.days.map((day) => (
                          <DayHead key={day} day={day} today={today} onDay={onDay} />
                        ))}
                      </Pane>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div ref={allDayBox} id={allDayRow} className="grid grid-cols-(--calendar-columns)">
              {/* biome-ignore lint/a11y/useKeyWithClickEvents: the row's own button beside it is the keyboard's way to the same sheet. */}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: a press on the All Day label opens the day's row, as the row does. */}
              <div
                onClick={shape === "row" ? () => rowButton(allDayBox.current)?.click() : undefined}
                className={cn("relative z-10 flex bg-background", shape === "row" ? "items-center justify-end pe-calendar-hour-x" : "items-start justify-center py-calendar-cell")}
              >
                {shape === "row" && (
                  <span className="text-calendar-chip">
                    <span data-slot="calendar-all-day" className="text-calendar-hour whitespace-nowrap text-muted-foreground">
                      {copy.calendar.allDayLabel}
                    </span>
                  </span>
                )}
                {busy && (
                  <span role="status" className="sr-only">
                    {copy.common.loadingLabel}
                  </span>
                )}
                {(folds || (chips && unfolded)) && (
                  <FoldButton open={unfolded} controls={allDayRow} onClick={() => setUnfolded((open) => !open)} className="ms-0 h-chip px-0">
                    <span className="sr-only">{unfolded ? copy.calendar.showLess : copy.calendar.showAll}</span>
                  </FoldButton>
                )}
              </div>
              <div className="min-w-0 overflow-x-clip">
                <div data-pager="" className="relative">
                  {weeks.map((week) => (
                    <Pane key={week.days[0]} step={week.step}>
                      {week.days.map((day) => {
                        const cell = (
                          <AllDayCell
                            key={day}
                            name={copy.calendar.allDayOf(dayName(day, today))}
                            items={chips ? (week.allDay.shown.get(day) ?? noItems) : noItems}
                            hidden={chips ? (week.allDay.folded.get(day) ?? 0) + (week.more[day] ?? 0) : 0}
                            busy={week.busy}
                            selected={week.step === 0 ? selected : null}
                            held={week.step === 0 ? held : null}
                            parts={parts}
                            lead={week.busy ? null : week.lead?.(day)}
                            shape={shape}
                          />
                        );
                        return shape === "line" ? (
                          <div key={day} className="flex min-w-0 items-start border-l">
                            <DayHead day={day} today={today} onDay={onDay} oneDay />
                            {cell}
                          </div>
                        ) : (
                          cell
                        );
                      })}
                    </Pane>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div aria-hidden data-slot="calendar-divider" className="relative z-30 h-hairline shrink-0 bg-border" />
        </>
      )}
      <WeekGrid
        weeks={weeks}
        days={days}
        today={today}
        from={hours.from}
        to={hours.to}
        timed={timed}
        drafted={drafted}
        selected={selected}
        held={held}
        parts={parts}
        edits={edits}
        glance={glance}
        onHeld={setHeld}
      />
    </section>
  );
}

const rowButton = (head: HTMLElement | null) => [...(head?.querySelectorAll<HTMLElement>("[data-slot=calendar-day-chip][data-row]") ?? [])].find((button) => !button.closest("[inert]"));

const dayHeadLook = "flex min-w-0 items-center gap-calendar-day-head-gap";
const weekHeadLook = "h-calendar-day-head justify-center border-l max-md:flex-col md:justify-start md:px-calendar-day-head-x";
const oneDayHeadLook = "h-calendar-day-line shrink-0 px-calendar-day-head-x";

function DayHead({ day, today, onDay, oneDay = false }: { day: string; today: string; onDay: DayPress | undefined; oneDay?: boolean }) {
  const weekday = weekdayOf(day);
  const isToday = day === today;
  const look = cn(dayHeadLook, oneDay ? oneDayHeadLook : weekHeadLook);
  const face = (
    <>
      <span aria-hidden className="text-calendar-weekday text-muted-foreground uppercase">
        <span className={cn(!oneDay && "md:hidden")}>{formatWeekdayOf(weekday, oneDay ? "short" : "narrow")}</span>
        {!oneDay && <span className="max-md:hidden">{formatWeekdayOf(weekday, "short")}</span>}
      </span>
      <span aria-hidden className={cn("grid size-calendar-today shrink-0 place-items-center rounded-full text-calendar-date", isToday && "bg-primary text-primary-foreground")}>
        {formatDay(day, { day: "numeric" })}
      </span>
    </>
  );
  if (!onDay || onDay.opens?.(day) === false) {
    return (
      <div aria-hidden data-slot="calendar-day-head" data-today={isToday ? "" : undefined} className={look}>
        {face}
      </div>
    );
  }
  return (
    <button
      type="button"
      data-slot="calendar-day-head"
      data-today={isToday ? "" : undefined}
      aria-label={onDay.label(dayName(day, today))}
      onClick={(event) => onDay.press(day, event.currentTarget)}
      className={cn(look, !oneDay && "w-full", "outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
    >
      {face}
    </button>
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
  lead: ReactNode;
  shape: CellShape;
}

type CellShape = "column" | "line" | "row";

const cellLooks: Record<CellShape, string> = {
  column: "flex-col gap-calendar-chips border-l px-calendar-cell py-calendar-cell",
  line: "max-h-calendar-day-row flex-1 flex-wrap items-center gap-calendar-chips gap-x-calendar-chip overflow-y-auto px-calendar-cell py-calendar-cell",
  row: "min-h-button-hit flex-1 items-center border-l",
};

function AllDayCell({ name, items, hidden, busy, selected, held, parts, lead, shape }: AllDayCellProps) {
  const oneDay = shape !== "column";
  return (
    <fieldset aria-label={name} data-slot="calendar-day-cell" className={cn("flex min-w-0", cellLooks[shape])}>
      {busy && <Skeleton aria-hidden className={cn("h-chip shrink-0 rounded-item", oneDay ? "w-calendar-row-chip" : "w-full", shape === "row" && "ms-calendar-text-x")} />}
      {lead}
      {items.map((item) => (
        <AllDayChip key={`${item.type}:${pieceKey(item)}:${item.field}`} item={item} selected={marked(item, selected, held)} parts={parts} oneDay={oneDay} />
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

const chipLook = "flex h-chip shrink-0 items-center gap-calendar-chip px-calendar-item-x text-calendar-chip";

function AllDayChip({ item, selected, parts, oneDay }: { item: DatedItem; selected: boolean; parts: ItemParts; oneDay: boolean }) {
  return (
    <ItemButton item={item} selected={selected} parts={parts} data-slot="calendar-chip" className={cn(chipLook, oneDay ? "w-fit max-w-calendar-row-chip" : "w-full")}>
      <ChipText item={item} />
    </ItemButton>
  );
}

interface WeekGridProps {
  weeks: readonly PlacedWeek[];
  days: readonly string[];
  today: string;
  from: number;
  to: number;
  timed: ReadonlyMap<string, Placed[]>;
  drafted: ReadonlyMap<string, Placed[]> | null;
  selected: string | null;
  held: string | null;
  parts: ItemParts;
  edits: GridEdits | null;
  glance: CalendarGlance | undefined;
  onHeld: (id: string | null) => void;
}

function GridDrag({ parts, options }: { parts: GridDragParts; options: GridDragOptions }) {
  useGridDrag(parts, options);
  return null;
}

const WeekGrid = memo(function WeekGrid({ weeks, days, today, from, to, timed, drafted, selected, held, parts, edits, glance, onHeld }: WeekGridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const dragParts = useMemo(() => ({ grid, scroller, ghost, said }), []);
  const quiet = useMemo(() => ({ "--calendar-quiet-from": percent(from), "--calendar-quiet-to": percent(to) }) as CSSProperties, [from, to]);
  const top = useRef(glance?.opens ?? from);
  useLayoutEffect(() => {
    const box = scroller.current;
    const body = grid.current;
    const calendar = box?.closest<HTMLElement>("[data-slot=calendar]");
    if (!box || !body || !calendar) return;
    const sizeTo = (tall: number) => calendar.style.setProperty("--calendar-height", `${tall}px`);
    sizeTo(calendar.clientHeight);
    let height = body.offsetHeight;
    let set = -1;
    const mark = () => calendar.toggleAttribute("data-scrolled", box.scrollTop > 0);
    const keep = () => {
      set = Math.floor((top.current / minutesInDay) * height);
      box.scrollTop = set;
      mark();
    };
    const note = () => {
      mark();
      if (height <= 0 || Math.abs(box.scrollTop - set) < 1) return;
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
    const outer = new ResizeObserver(([entry]) => sizeTo(entry?.contentBoxSize[0]?.blockSize ?? calendar.clientHeight));
    outer.observe(calendar);
    box.addEventListener("scroll", note, { passive: true });
    return () => {
      observer.disconnect();
      outer.disconnect();
      box.removeEventListener("scroll", note);
    };
  }, []);

  function onSlot(event: MouseEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null;
    const day = target?.closest("button, [inert], [data-paging]") ? undefined : target?.closest<HTMLElement>("fieldset[data-day]")?.dataset.day;
    const body = grid.current;
    if (!day || !body) return;
    if (!edits) return glance?.onEmpty(day);
    const rect = body.getBoundingClientRect();
    edits.onDraft(spanTimes(clickSpan(day, minutesAt(event.clientY - rect.top, rect.height / 24), edits.snap), parts.timeZone));
  }

  return (
    <div
      ref={scroller}
      data-slot="calendar-scroller"
      className={cn("relative min-h-0 flex-1 overflow-x-hidden", !glance ? "overflow-y-auto overscroll-contain" : glance.scrolls ? "overflow-y-auto" : "overflow-y-hidden")}
    >
      {edits && (
        <GridDrag
          parts={dragParts}
          options={{ days, snap: edits.snap, timeZone: parts.timeZone, timed, drafted, held, onDraft: edits.onDraft, onPlace: edits.onPlace, onLift: edits.onLift, onHeld }}
        />
      )}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: New Block in the toolbar, or a glance's own link, is the keyboard's way to the same place. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a click on an empty slot starts a draft there, or in a glance opens the day; New Block or the glance's link does it by keyboard. */}
      <div ref={grid} data-slot="calendar-grid" style={quiet} className="relative grid grid-cols-(--calendar-columns) select-none [-webkit-touch-callout:none]" onClick={onSlot}>
        <div aria-hidden data-slot="calendar-gutter" className="relative z-10">
          {hourLabels.map((hour) => (
            <span
              key={hour}
              data-slot="calendar-hour"
              data-quiet={hour * 60 < from || hour * 60 >= to ? "" : undefined}
              style={{ top: percent(hour * 60) }}
              className="absolute end-calendar-hour-x mt-calendar-hour-y text-calendar-hour whitespace-nowrap text-muted-foreground data-quiet:text-faint"
            >
              {formatHour(hour)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 overflow-x-clip">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {hourMarks.map((hour) => (
              <div key={hour} style={{ top: percent(hour * 60) }} className="absolute inset-x-0 border-t" />
            ))}
          </div>
          <div data-pager="" className="relative h-full">
            {weeks.map((week) => (
              <WeekColumns
                key={week.days[0]}
                step={week.step}
                days={week.days}
                today={today}
                busy={week.busy}
                timed={week.timed}
                drafted={week.step === 0 ? drafted : null}
                selected={week.step === 0 ? selected : null}
                held={week.step === 0 ? held : null}
                parts={parts}
              />
            ))}
          </div>
          {edits && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 z-20 contain-strict data-dragging:pointer-events-auto data-[dragging=move]:cursor-grabbing data-[dragging=new]:cursor-ns-resize data-[dragging=resize]:cursor-ns-resize"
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
          )}
        </div>
      </div>
      {edits && <p ref={said} aria-live="polite" className="sr-only" />}
    </div>
  );
});

interface WeekColumnsProps {
  step: Slot;
  days: readonly string[];
  today: string;
  busy: boolean;
  timed: ReadonlyMap<string, Placed[]>;
  drafted: ReadonlyMap<string, Placed[]> | null;
  selected: string | null;
  held: string | null;
  parts: ItemParts;
}

const WeekColumns = memo(function WeekColumns({ step, days, today, busy, timed, drafted, selected, held, parts }: WeekColumnsProps) {
  return (
    <Pane step={step} fill>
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
        <div aria-hidden data-slot="calendar-loading" className="pointer-events-none absolute inset-0">
          {days.map((day) => (
            <div key={day} className="min-w-0">
              <Skeleton className="rounded-item" />
            </div>
          ))}
        </div>
      )}
      {days.includes(today) && <NowLine column={days.indexOf(today) + 1} timeZone={parts.timeZone} />}
    </Pane>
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
    <fieldset aria-label={dayName(day, today ? day : "")} data-day={day} className="relative min-w-0 overflow-x-clip border-l">
      {placed.map(({ item, ...place }) => {
        const ends = isBlockItem(item) && place.ends;
        const chosen = marked(item, selected, held);
        return (
          <Fragment key={`${item.type}:${pieceKey(item)}:${item.field}`}>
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
                data-item-id={pieceKey(item)}
                style={
                  {
                    ...spanStyle(place),
                    "--handle-above": `min(var(--spacing-calendar-handle-above), ${percent((place.span.bottom - place.span.top) / 2)})`,
                    top: `calc(${percent(place.span.bottom)} - var(--handle-above))`,
                    height: undefined,
                  } as CSSProperties
                }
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
  const calendar = button.closest("[data-slot=calendar]");
  const others = (calendar ? shownOnly(calendar, "button[data-item-id]") : []).filter((other) => other.dataset.itemId !== button.dataset.itemId);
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
      data-item-id={pieceKey(item)}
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
      <span className={cn("min-w-0 truncate max-md:text-clip", item.done && "text-faint line-through")}>{item.title}</span>
    </>
  );
}

function NowLine({ column, timeZone }: { column: number; timeZone: string }) {
  const now = useMinuteClock();
  const { minutes } = zonedWall(now.toISOString(), timeZone);
  return (
    <div aria-hidden data-slot="calendar-now" style={{ top: percent(minutes), gridColumn: `${column} / span 1` }} className="pointer-events-none absolute inset-x-0 z-10">
      <div className="flex h-calendar-now-line -translate-y-1/2 items-center bg-now-line">
        <span className="-ms-calendar-now-dot-x size-calendar-now-dot shrink-0 rounded-full bg-now-line" />
      </div>
    </div>
  );
}
