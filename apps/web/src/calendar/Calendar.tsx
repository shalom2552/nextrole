import {
  type BlockTimes,
  blockType,
  copy,
  type DatedItem,
  type EntitySlug,
  formatClock,
  formatClockRange,
  formatDay,
  formatHour,
  formatLongDay,
  formatShortClockRange,
  formatWeekdayOf,
  isBlockItem,
  minutesInDay,
  type ResolvedEntityType,
  taskType,
  weekdayOf,
  zonedWall,
} from "@nextrole/shared";
import { type ComponentProps, type CSSProperties, type KeyboardEvent, memo, type MouseEvent, type ReactNode, type RefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarRangeIcon, ChevronRightIcon, PlusIcon, RepeatIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { grip } from "../components/drag-start";
import { IconButton } from "../components/IconButton";
import { entityLooks } from "../entities/look";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { usePaletteHex } from "../option-lists/colors";
import { colorStyle } from "../option-lists/OptionBadge";
import { type GridDragOptions, type GridDragParts, useGridDrag } from "./grid-drag";
import { TaskTick, useShownDone } from "../tasks/TaskTick";
import { DayCount, HeadTasks, tickableOf, useDayCounts } from "./DayTasks";
import { chipLanes, chipsFit, clickSpan, type HeadDay, headDays, minutesAt, pieceKey, type Placed, placeTimed, shortestMinutes as shortest, spanTimes } from "./layout";

export interface WeekItems {
  days: readonly string[];
  items: readonly DatedItem[];
  more: Readonly<Record<string, number>>;
  busy: boolean;
}

export type HeadLook = "names" | "counts" | "summary";

type OpenFromHead = (day: string, opener: HTMLElement, overBlocks: boolean) => void;

export interface CalendarHead {
  openDay?: ((day: string) => void) | undefined;
  openMore: OpenFromHead;
  openTasks: OpenFromHead;
  look: HeadLook;
}

type OpenFromDay = (day: string, opener: HTMLElement) => void;

type DayHead = Omit<CalendarHead, "openMore" | "openTasks"> & { openMore: OpenFromDay; openTasks: OpenFromDay };

export interface CalendarEdits {
  snap: number;
  draft: BlockTimes | null;
  onDraft: (times: BlockTimes) => void;
  onPlace: (item: DatedItem, times: BlockTimes) => Promise<boolean> | undefined;
  canLand?: (item: DatedItem, day: string) => boolean;
  onLift: () => () => void;
  onDelete: (item: DatedItem) => boolean;
  head?: CalendarHead;
}

export interface CalendarPlan {
  counts: ReadonlyMap<string, number> | null;
  onAdd: (day: string) => void;
}

export interface CalendarGlance {
  opens: number;
  fits: boolean;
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
  plan?: CalendarPlan;
}

export type CalendarProps = CalendarView & ((CalendarEdits & { glance?: undefined }) | ({ [Key in keyof CalendarEdits]?: undefined } & { glance: CalendarGlance }));

interface GridEdits {
  snap: number;
  onDraft: (times: BlockTimes) => void;
  onPlace: (item: DatedItem, times: BlockTimes) => Promise<boolean> | undefined;
  canLand: ((item: DatedItem, day: string) => boolean) | undefined;
  onLift: () => () => void;
}

interface ItemParts {
  timeZone: string;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem, opener: HTMLElement) => void;
  onDelete: (item: DatedItem) => boolean;
  hexOf: (id: string | null) => string | undefined;
}

const headChips = 2;
const hourLabels = Array.from({ length: 24 }, (_, index) => index);
const hourMarks = hourLabels.slice(1);
const percent = (minutes: number) => `${(minutes / minutesInDay) * 100}%`;
const noPieces: readonly Placed[] = [];

const itemLook = "overflow-hidden rounded-item border border-rule-strong bg-surface-2 text-start text-foreground transition-colors [--tint-edge:var(--rule-strong)] data-dragged:opacity-idle";
const timeLook = "w-full truncate text-calendar-time text-muted-foreground";

function itemWhen(item: DatedItem, timeZone: string): string {
  const when = item.at === null ? copy.calendar.allDay : item.end === null ? formatClock(item.at, timeZone) : copy.calendar.timeRange(formatClock(item.at, timeZone), formatClock(item.end, timeZone));
  return item.done ? copy.calendar.done(when) : when;
}

export const itemLabel = (item: DatedItem, noun: string, timeZone: string) =>
  copy.calendar.itemName(
    item.title,
    noun,
    itemWhen(item, timeZone),
    item.routine ? copy.calendar.routineMark : item.occurrence !== undefined || item.rule !== undefined || item.ahead ? copy.calendar.repeatsMark : undefined,
  );

export function nounsOf(types: readonly ResolvedEntityType[]): (item: DatedItem) => string {
  const nouns = new Map(types.flatMap((type) => type.fields.map((field) => [`${type.slug}:${field.key}`, field.calendarNoun?.title.one ?? field.label] as const)));
  return (item) => nouns.get(`${item.type}:${item.field}`) ?? "";
}

export const dayName = (day: string, today: string) => {
  const name = formatLongDay(day);
  return day === today ? copy.calendar.todayName(name) : name;
};

export const weekdayName = (day: string) => formatWeekdayOf(weekdayOf(day), "long");

const marked = (item: DatedItem, selected: string | null, held: string | null) => {
  const key = pieceKey(item);
  return key === selected || key === held;
};

const inColumn = (pieces: readonly Placed[], key: string | null) => (key !== null && pieces.some(({ item }) => pieceKey(item) === key) ? key : null);

const samePiece = (a: Placed, b: Placed | undefined) =>
  b !== undefined &&
  a.item === b.item &&
  a.span.top === b.span.top &&
  a.span.bottom === b.span.bottom &&
  a.lane === b.lane &&
  a.lanes === b.lanes &&
  a.pin?.top === b.pin?.top &&
  a.pin?.slot === b.pin?.slot &&
  a.chipFrom === b.chipFrom &&
  a.continues === b.continues &&
  a.ends === b.ends;

const samePieces = (a: readonly Placed[], b: readonly Placed[]) => a === b || (a.length === b.length && a.every((piece, index) => samePiece(piece, b[index])));

export const shownOnly = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => !element.closest("[inert]"));

const noDays: readonly string[] = [];
type Slot = -1 | 0 | 1;
const noItems: readonly DatedItem[] = [];
const noMore: Readonly<Record<string, number>> = {};
const noDelete = () => false;

interface PlacedWeek {
  step: Slot;
  days: readonly string[];
  more: Readonly<Record<string, number>>;
  busy: boolean;
  timed: ReadonlyMap<string, Placed[]>;
  head: ReadonlyMap<string, HeadDay>;
}

const withoutChips = (timed: ReadonlyMap<string, Placed[]>) => new Map([...timed].map(([day, placed]) => [day, placed.filter(({ pin }) => pin === null).map((each) => ({ ...each, chipFrom: null }))]));

interface GridScale {
  width: number;
  rem: number;
  minutes: number;
  least: number;
}

const minutesOf = (length: number, hour: number) => Math.max(shortest, Math.ceil((length * 60) / hour));

function useGridScale(calendar: RefObject<HTMLElement | null>, dayCount: number): GridScale {
  const [scale, setScale] = useState<GridScale>({ width: 0, rem: 0, minutes: shortest, least: shortest });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new day count changes the column width while the section keeps its size.
  useLayoutEffect(() => {
    const box = calendar.current;
    if (!box) return;
    const grid = box.querySelector<HTMLElement>("[data-slot=calendar-grid]");
    const measure = () => {
      const width = box.querySelector<HTMLElement>("[data-step='0'] [data-slot=calendar-day]")?.clientWidth ?? 0;
      const hour = (grid?.offsetHeight ?? 0) / 24;
      const style = getComputedStyle(box);
      const row = Number.parseFloat(style.getPropertyValue("--calendar-over-row"));
      const item = Number.parseFloat(style.getPropertyValue("--calendar-item-least"));
      if (width === 0 || hour === 0 || !Number.isFinite(row) || !Number.isFinite(item)) return;
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const minutes = minutesOf(row, hour);
      const least = minutesOf(item, hour);
      setScale((was) => (was.width === width && was.rem === rem && was.minutes === minutes && was.least === least ? was : { width, rem, minutes, least }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    if (grid) observer.observe(grid);
    return () => observer.disconnect();
  }, [calendar, dayCount]);
  return scale;
}

function useTimed(week: WeekItems | null | undefined, timeZone: string, { minutes, least }: GridScale) {
  const days = week?.days ?? noDays;
  const items = week?.items ?? noItems;
  return useMemo(() => placeTimed(items, days, timeZone, shortest, minutes, least), [items, days, timeZone, minutes, least]);
}

function usePlaced(step: Slot, week: WeekItems | null | undefined, placed: ReadonlyMap<string, Placed[]>, timeZone: string, fits: boolean): PlacedWeek | null {
  const days = week?.days ?? noDays;
  const items = week?.items ?? noItems;
  const more = week?.more ?? noMore;
  const timed = useMemo(() => (fits ? placed : withoutChips(placed)), [placed, fits]);
  const head = useMemo(() => headDays(items, days, timeZone, !fits), [items, days, timeZone, fits]);
  const busy = week?.busy ?? false;
  return useMemo(() => (week ? { step, days, more, busy, timed, head } : null), [week, step, days, more, busy, timed, head]);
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
  canLand,
  onLift,
  onDelete = noDelete,
  head,
  glance,
  plan,
}: CalendarProps) {
  const planned = plan !== undefined;
  const shownToday = planned ? "" : today;
  const dayLabel = useCallback((day: string) => (planned ? weekdayName(day) : dayName(day, today)), [planned, today]);
  const hexOf = usePaletteHex();
  const current = useMemo(() => ({ days, items, more, busy }), [days, items, more, busy]);
  const calendar = useRef<HTMLElement>(null);
  const scale = useGridScale(calendar, days.length);
  const shownTimed = useTimed(current, timeZone, scale);
  const beforeTimed = useTimed(previous, timeZone, scale);
  const afterTimed = useTimed(next, timeZone, scale);
  const fitsWith = (placed: ReadonlyMap<string, Placed[]>) => glance !== undefined || scale.width === 0 || chipsFit(scale.width, scale.rem, chipLanes(placed));
  const fits = fitsWith(shownTimed);
  const shown = usePlaced(0, current, shownTimed, timeZone, fits) as PlacedWeek;
  const before = usePlaced(-1, previous, beforeTimed, timeZone, fitsWith(beforeTimed));
  const after = usePlaced(1, next, afterTimed, timeZone, fitsWith(afterTimed));
  const dayHead = useMemo<DayHead | undefined>(
    () => head && { ...head, openMore: (day, opener) => head.openMore(day, opener, !fits), openTasks: (day, opener) => head.openTasks(day, opener, !fits) },
    [head, fits],
  );
  const weeks = useMemo(() => [before, shown, after].filter((week) => week !== null), [before, shown, after]);
  const { timed } = shown;
  const [held, setHeld] = useState<string | null>(null);
  const parts = useMemo<ItemParts>(() => ({ timeZone, labelOf, onOpen, onDelete, hexOf }), [timeZone, labelOf, onOpen, onDelete, hexOf]);
  const edits = useMemo<GridEdits | null>(
    () => (snap === undefined || onDraft === undefined || onPlace === undefined || onLift === undefined ? null : { snap, onDraft, onPlace, canLand, onLift }),
    [snap, onDraft, onPlace, canLand, onLift],
  );
  const drafted = useMemo(
    () => (draft ? placeTimed([{ type: blockType.slug, id: "", title: "", field: "", day: "", at: draft.start, end: draft.end, color: null }], days, timeZone, shortest) : null),
    [draft, days, timeZone],
  );
  const first = days[0] ?? today;
  const oneDay = days.length === 1;
  const fit = useMemo(() => (glance?.fits ? fitAround(hours, timed) : null), [glance?.fits, hours, timed]);
  const shownHours = fit ?? hours;
  const style = { "--calendar-days": days.length, "--calendar-hours-shown": Math.max(1, (shownHours.to - shownHours.from) / 60), "--calendar-shortest": scale.least } as CSSProperties;
  const headBox = useRef<HTMLDivElement>(null);
  const headHeight = useRef(0);
  useLayoutEffect(() => {
    const box = headBox.current;
    if (!box) return;
    if (busy) {
      box.style.minHeight = `${headHeight.current}px`;
      return;
    }
    box.style.minHeight = "";
    headHeight.current = box.offsetHeight;
  });

  return (
    <section
      ref={calendar}
      data-slot="calendar"
      aria-label={planned ? copy.calendar.routineWeek : days.length === 1 ? dayLabel(first) : copy.calendar.weekOf(formatDay(first, { month: "short", day: "numeric" }))}
      aria-busy={busy}
      data-one-day={oneDay ? "" : undefined}
      data-glance={glance ? "" : undefined}
      data-fits={fit ? "" : undefined}
      style={style}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {!glance && (
        <>
          <div ref={headBox} data-slot="calendar-head" className="grid shrink-0 grid-cols-(--calendar-columns)">
            <div className="relative z-10 flex items-start justify-center bg-background py-calendar-cell">
              {busy && (
                <span role="status" className="sr-only">
                  {copy.common.loadingLabel}
                </span>
              )}
            </div>
            <div className="min-w-0 overflow-x-clip">
              <div data-pager="" className="relative">
                {weeks.map((week) => (
                  <Pane key={week.days[0]} step={week.step}>
                    {week.days.map((day) => (
                      <DayCell
                        key={day}
                        day={day}
                        name={dayLabel(day)}
                        today={shownToday}
                        content={week.head.get(day) ?? noHead}
                        more={week.more[day] ?? 0}
                        busy={week.busy}
                        selected={week.step === 0 ? selected : null}
                        held={week.step === 0 ? held : null}
                        parts={parts}
                        head={dayHead}
                        plan={plan && { ...plan, count: plan.counts && (plan.counts.get(day) ?? 0), oneDay }}
                      />
                    ))}
                  </Pane>
                ))}
              </div>
            </div>
          </div>
          <div aria-hidden data-slot="calendar-divider" className="relative z-30 h-hairline shrink-0 bg-border" />
        </>
      )}
      <WeekGrid
        weeks={weeks}
        days={days}
        today={shownToday}
        dayLabel={dayLabel}
        from={hours.from}
        to={hours.to}
        timed={timed}
        drafted={drafted}
        selected={selected}
        held={held}
        parts={parts}
        edits={edits}
        glance={glance}
        opens={fit?.from ?? glance?.opens}
        onHeld={setHeld}
      />
    </section>
  );
}

function fitAround(hours: { from: number; to: number }, timed: ReadonlyMap<string, Placed[]>) {
  let { from, to } = hours;
  for (const pieces of timed.values())
    for (const { span } of pieces) {
      from = Math.min(from, Math.floor(span.top / 60) * 60);
      to = Math.max(to, Math.ceil(span.bottom / 60) * 60);
    }
  return { from, to };
}

const noHead: HeadDay = { chips: [], tasks: [] };

function DateFace({ day, today }: { day: string; today: boolean }) {
  const weekday = weekdayOf(day);
  return (
    <>
      <span aria-hidden className="text-calendar-weekday text-faint uppercase">
        <span data-weekday="narrow">{formatWeekdayOf(weekday, "narrow")}</span>
        <span data-weekday="short">{formatWeekdayOf(weekday, "short")}</span>
      </span>
      <span aria-hidden className={cn("grid size-calendar-today shrink-0 place-items-center rounded-full text-calendar-date", today && "bg-primary text-primary-foreground")}>
        {formatDay(day, { day: "numeric" })}
      </span>
    </>
  );
}

const pressLook = "outline-none transition-colors hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring";

function DayDate({ day, name, today, openDay }: { day: string; name: string; today: boolean; openDay: ((day: string) => void) | undefined }) {
  const face = <DateFace day={day} today={today} />;
  const look = "flex min-w-0 items-center gap-calendar-day-head-gap self-start rounded-item px-calendar-head-x py-calendar-date-y";
  if (!openDay)
    return (
      <div aria-hidden data-slot="calendar-day-head" className={look}>
        {face}
      </div>
    );
  return (
    <button type="button" data-slot="calendar-day-head" aria-label={name} onClick={() => openDay(day)} className={cn(look, pressLook)}>
      {face}
    </button>
  );
}

function DaySummary({ day, name, today, content, parts, onOpen }: { day: string; name: string; today: string; content: HeadDay; parts: ItemParts; onOpen: DayHead["openMore"] }) {
  const counts = useDayCounts(content.tasks, content.chips, today);
  const { open, overdue, done } = counts.tasks;
  const [first, ...rest] = content.chips;
  const firstHex = first && parts.hexOf(first.color);
  return (
    <button
      type="button"
      data-slot="calendar-day-summary"
      data-day={day}
      aria-label={[name, counts.label].filter(Boolean).join(", ")}
      onClick={(event) => onOpen(day, event.currentTarget)}
      className={cn("relative flex min-w-0 flex-1 items-center gap-calendar-day-head-gap rounded-item px-calendar-head-x py-calendar-date-y", pressLook)}
    >
      <DateFace day={day} today={day === today} />
      {first && (
        <span className="flex min-w-0 gap-calendar-chips">
          <span style={firstHex === undefined ? undefined : colorStyle(firstHex)} className={cn(itemLook, summaryChipLook)}>
            <ChipText item={first} />
          </span>
          {rest.length > 0 && <span className={cn(itemLook, summaryChipLook, "shrink-0 tabular-nums")}>{`+${rest.length}`}</span>}
        </span>
      )}
      {open + done > 0 && (
        <span className="ms-auto flex shrink-0 items-center gap-inline text-calendar-task text-muted-foreground">
          <span>
            {open > 0 ? copy.calendar.taskCount(open) : copy.calendar.doneTasks(done)}
            {open > 0 && overdue > 0 && (
              <>
                {copy.calendar.countJoin}
                <span className="text-overdue">{copy.calendar.overdueCount(overdue)}</span>
              </>
            )}
          </span>
          <ChevronRightIcon aria-hidden className="size-icon text-faint" />
        </span>
      )}
    </button>
  );
}

interface DayCellProps {
  day: string;
  name: string;
  today: string;
  content: HeadDay;
  more: number;
  busy: boolean;
  selected: string | null;
  held: string | null;
  parts: ItemParts;
  head: DayHead | undefined;
  plan: PlanDay | undefined;
}

type PlanDay = CalendarPlan & { count: number | null; oneDay: boolean };

const headLine = "flex min-h-calendar-task min-w-0 items-center";

function DayCell({ day, name, today, content, more, busy, selected, held, parts, head, plan }: DayCellProps) {
  if (plan) return <PlanCell day={day} name={name} plan={plan} />;
  const chips = content.chips.slice(0, headChips);
  const hidden = content.chips.length - chips.length + more;
  const summary = head?.look === "summary";
  const rest = head && hidden > 0 && (
    <button
      type="button"
      data-slot="calendar-more"
      data-day={day}
      aria-label={copy.calendar.more(hidden)}
      onClick={(event) => head.openMore(day, event.currentTarget)}
      className={cn("relative flex h-calendar-task shrink-0 items-center rounded-item px-calendar-chip-x text-calendar-chip text-muted-foreground tabular-nums hover:text-foreground", pressLook)}
    >
      {`+${hidden}`}
    </button>
  );
  return (
    <fieldset
      aria-label={copy.calendar.allDayOf(name)}
      data-slot="calendar-day-cell"
      data-today={day === today ? "" : undefined}
      className="flex min-w-0 flex-col gap-calendar-rows border-l p-calendar-cell"
    >
      {summary ? (
        <DaySummary day={day} name={name} today={today} content={busy ? noHead : content} parts={parts} onOpen={head.openMore} />
      ) : (
        <div className="flex min-w-0 flex-wrap items-center">
          <DayDate day={day} name={name} today={day === today} openDay={head?.openDay} />
          {head?.look === "names" && !busy && <HeadTasks day={day} tasks={content.tasks} today={today} onOpen={head.openTasks} />}
        </div>
      )}
      {summary ? null : busy ? (
        <Skeleton aria-hidden className="h-chip w-full shrink-0 rounded-item" />
      ) : head?.look === "counts" ? (
        <div className={headLine}>
          <DayCount day={day} tasks={content.tasks} others={content.chips} today={today} onOpen={head.openMore} />
        </div>
      ) : (
        <>
          {chips.map((item, index) => (
            <div key={`${item.type}:${pieceKey(item)}:${item.field}`} className={cn(headLine, "gap-calendar-chips")}>
              <AllDayChip item={item} selected={marked(item, selected, held)} parts={parts} />
              {index === chips.length - 1 && rest}
            </div>
          ))}
          {chips.length === 0 && rest && <div className={headLine}>{rest}</div>}
        </>
      )}
    </fieldset>
  );
}

function PlanCell({ day, name, plan }: { day: string; name: string; plan: PlanDay }) {
  const weekday = weekdayOf(day);
  return (
    <fieldset aria-label={plan.count === null ? name : copy.calendar.planDay(name, plan.count)} data-slot="calendar-day-cell" className="flex min-w-0 flex-col border-l p-calendar-cell">
      <div data-slot="calendar-plan-head" className="flex min-w-0 items-center">
        <span aria-hidden className="flex min-w-0 items-center gap-calendar-day-head-gap px-calendar-head-x py-calendar-date-y">
          {plan.oneDay ? (
            <span className="flex h-calendar-today min-w-0 items-center text-calendar-date">
              <span className="truncate">{name}</span>
            </span>
          ) : (
            <span className="flex h-calendar-today min-w-0 items-center text-calendar-date">
              <span data-weekday="narrow">{formatWeekdayOf(weekday, "narrow")}</span>
              <span data-weekday="short" className="truncate">
                {formatWeekdayOf(weekday, "short")}
              </span>
            </span>
          )}
          {plan.count !== null && <span className="truncate text-calendar-weekday text-faint tabular-nums">{plan.oneDay ? copy.calendar.blockCount(plan.count) : plan.count}</span>}
        </span>
        <IconButton label={copy.calendar.addOn(name)} icon={PlusIcon} className="ms-auto" onClick={() => plan.onAdd(day)} />
      </div>
    </fieldset>
  );
}

const chipLook = "relative flex h-calendar-task min-w-0 flex-1 items-center gap-calendar-chip overflow-visible border-0 px-calendar-chip-x text-calendar-chip";
const summaryChipLook = "flex h-chip min-w-0 items-center gap-calendar-chip border-0 px-calendar-chip-x text-calendar-chip";

function AllDayChip({ item, selected, parts }: { item: DatedItem; selected: boolean; parts: ItemParts }) {
  return (
    <ItemButton item={item} selected={selected} parts={parts} data-slot="calendar-chip" className={chipLook}>
      <ChipText item={item} />
    </ItemButton>
  );
}

interface WeekGridProps {
  weeks: readonly PlacedWeek[];
  days: readonly string[];
  today: string;
  dayLabel: (day: string) => string;
  from: number;
  to: number;
  timed: ReadonlyMap<string, Placed[]>;
  drafted: ReadonlyMap<string, Placed[]> | null;
  selected: string | null;
  held: string | null;
  parts: ItemParts;
  edits: GridEdits | null;
  glance: CalendarGlance | undefined;
  opens: number | undefined;
  onHeld: (id: string | null) => void;
}

function GridDrag({ parts, options }: { parts: GridDragParts; options: GridDragOptions }) {
  useGridDrag(parts, options);
  return null;
}

const WeekGrid = memo(function WeekGrid({ weeks, days, today, dayLabel, from, to, timed, drafted, selected, held, parts, edits, glance, opens, onHeld }: WeekGridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const dragParts = useMemo(() => ({ grid, scroller, ghost, said }), []);
  const quiet = useMemo(() => ({ "--calendar-quiet-from": percent(from), "--calendar-quiet-to": percent(to) }) as CSSProperties, [from, to]);
  const top = useRef(opens ?? from);
  const scrollTo = useRef<((minutes: number) => void) | null>(null);
  useLayoutEffect(() => {
    const box = scroller.current;
    const body = grid.current;
    const calendar = box?.closest<HTMLElement>("[data-slot=calendar]");
    if (!box || !body || !calendar) return;
    const sizeTo = (tall: number) => calendar.style.setProperty("--calendar-room", `${tall}px`);
    sizeTo(box.clientHeight);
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
    scrollTo.current = (minutes) => {
      top.current = minutes;
      keep();
    };
    const observer = new ResizeObserver(([entry]) => {
      const next = entry?.borderBoxSize[0]?.blockSize ?? body.offsetHeight;
      if (next === height) return;
      height = next;
      keep();
    });
    observer.observe(body);
    const outer = new ResizeObserver(([entry]) => sizeTo(entry?.contentBoxSize[0]?.blockSize ?? box.clientHeight));
    outer.observe(box);
    box.addEventListener("scroll", note, { passive: true });
    return () => {
      scrollTo.current = null;
      observer.disconnect();
      outer.disconnect();
      box.removeEventListener("scroll", note);
    };
  }, []);
  const fits = glance?.fits === true;
  useLayoutEffect(() => {
    if (fits && opens !== undefined) scrollTo.current?.(opens);
  }, [fits, opens]);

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
      className={cn("relative min-h-0 flex-1 overflow-x-hidden", !glance ? "overflow-y-auto overscroll-contain" : glance.fits ? "overflow-y-hidden" : "overflow-y-auto")}
    >
      {edits && (
        <GridDrag
          parts={dragParts}
          options={{
            days,
            dayLabel,
            snap: edits.snap,
            timeZone: parts.timeZone,
            timed,
            drafted,
            held,
            onDraft: edits.onDraft,
            onPlace: edits.onPlace,
            canLand: edits.canLand,
            onLift: edits.onLift,
            onHeld,
          }}
        />
      )}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: New Block in the toolbar, or a glance's own link, is the keyboard's way to the same place. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a click on an empty slot starts a draft there, or in a glance opens the day; New Block or the glance's link does it by keyboard. */}
      <div ref={grid} data-slot="calendar-grid" style={quiet} className="relative grid grid-cols-(--calendar-columns) select-none [-webkit-touch-callout:none]" onClick={onSlot}>
        <div aria-hidden data-slot="calendar-gutter" className="relative z-10">
          {hourLabels.map((hour) => (
            <span key={hour} data-slot="calendar-hour" style={{ top: percent(hour * 60) }} className="absolute end-calendar-hour-x mt-calendar-hour-y text-calendar-hour whitespace-nowrap text-faint">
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
                dayLabel={dayLabel}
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
                className={cn(
                  itemLook,
                  "absolute top-0 left-0 flex flex-col px-calendar-item-x py-calendar-item-y text-calendar-title data-[kind=block]:shadow-lg data-[kind=new]:border-dashed data-[kind=new]:border-ring",
                )}
              >
                <span data-slot="calendar-ghost-title" className="w-full truncate max-md:text-clip" />
                <span data-slot="calendar-item-time" className={timeLook}>
                  <span data-clock="long" />
                  <span data-clock="short" />
                </span>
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
  dayLabel: (day: string) => string;
  busy: boolean;
  timed: ReadonlyMap<string, Placed[]>;
  drafted: ReadonlyMap<string, Placed[]> | null;
  selected: string | null;
  held: string | null;
  parts: ItemParts;
}

const WeekColumns = memo(function WeekColumns({ step, days, today, dayLabel, busy, timed, drafted, selected, held, parts }: WeekColumnsProps) {
  const now = zonedWall(useMinuteClock().toISOString(), parts.timeZone).minutes;
  return (
    <Pane step={step} fill>
      {days.map((day) => {
        const placed = timed.get(day) ?? noPieces;
        return (
          <DayColumn
            key={day}
            day={day}
            name={dayLabel(day)}
            today={day === today}
            pastUntil={day < today ? minutesInDay : day === today ? now : 0}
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

const spanStyle = ({ span, lane, lanes }: Pick<Placed, "span" | "lane" | "lanes">) =>
  ({ top: percent(span.top), "--item-minutes": span.bottom - span.top, "--item-lane": lane, "--item-lanes": lanes }) as CSSProperties;

const placeStyle = (place: Omit<Placed, "item">): CSSProperties =>
  place.pin
    ? ({ top: percent(place.pin.top), "--item-lane": place.lane, "--item-lanes": place.lanes, "--item-slot": place.pin.slot } as CSSProperties)
    : ({ ...spanStyle(place), ...(place.chipFrom !== null && { "--item-chip-from": place.chipFrom }) } as CSSProperties);

interface DayColumnProps {
  day: string;
  name: string;
  today: boolean;
  pastUntil: number;
  placed: readonly Placed[];
  draft: readonly Placed[];
  selected: string | null;
  held: string | null;
  parts: ItemParts;
}

const sameColumn = (a: DayColumnProps, b: DayColumnProps) =>
  a.day === b.day &&
  a.name === b.name &&
  a.today === b.today &&
  a.pastUntil === b.pastUntil &&
  a.selected === b.selected &&
  a.held === b.held &&
  a.parts === b.parts &&
  samePieces(a.placed, b.placed) &&
  samePieces(a.draft, b.draft);

const DayColumn = memo(function DayColumn({ day, name, today, pastUntil, placed, draft, selected, held, parts }: DayColumnProps) {
  return (
    <fieldset aria-label={name} data-slot="calendar-day" data-day={day} data-today={today ? "" : undefined} className="relative min-w-0 overflow-x-clip border-l">
      {placed.map(({ item, ...place }) => (
        <TimedItem
          key={`${item.type}:${pieceKey(item)}:${item.field}:${item.day}`}
          item={item}
          place={place}
          chosen={marked(item, selected, held)}
          past={place.span.bottom <= pastUntil}
          parts={parts}
        />
      ))}
      {draft.map((piece) => (
        <div
          key={piece.span.top}
          aria-hidden
          data-slot="calendar-draft"
          style={spanStyle(piece)}
          className={cn(itemLook, "pointer-events-none absolute z-10 flex flex-col border-dashed border-ring py-calendar-item-y text-calendar-title")}
        >
          <span className="w-full truncate max-md:text-clip">{copy.records.page.new(copy.terms.block)}</span>
          {piece.item.at && piece.item.end && <ItemClock start={piece.item.at} end={piece.item.end} timeZone={parts.timeZone} />}
        </div>
      ))}
    </fieldset>
  );
}, sameColumn);

export function inSight(element: HTMLElement): boolean {
  const area = element.closest("[data-slot=calendar-scroller]")?.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return area === undefined || (box.bottom >= area.top && box.top <= area.bottom);
}

export function itemAfter(button: HTMLElement, series?: string): HTMLElement | undefined {
  const calendar = button.closest("[data-slot=calendar]");
  const going = (id = "") => id === button.dataset.itemId || (series !== undefined && (id === series || id.startsWith(`${series}:`)));
  const others = (calendar ? shownOnly(calendar, "button[data-item-id]") : []).filter((other) => !going(other.dataset.itemId));
  return others.find((other) => button.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) ?? others.at(-1);
}

interface TimedItemProps {
  item: DatedItem;
  place: Omit<Placed, "item">;
  chosen: boolean;
  past: boolean;
  parts: ItemParts;
}

function TimedItem({ item, place, chosen, past, parts }: TimedItemProps) {
  const button = useRef<HTMLButtonElement>(null);
  const ends = isBlockItem(item) && place.ends;
  const task = item.type === taskType.slug && item.end === null;
  return (
    <>
      <ItemButton
        ref={button}
        item={item}
        selected={chosen}
        parts={parts}
        data-slot="calendar-item"
        data-continues={place.continues ? "" : undefined}
        data-ends={ends ? "" : undefined}
        data-past={past ? "" : undefined}
        data-pinned={place.pin ? "" : undefined}
        data-chips={place.chipFrom !== null ? "" : undefined}
        style={placeStyle(place)}
        className={cn("absolute flex flex-col py-calendar-item-y", item.end === null ? "flex-row items-center gap-calendar-chip border-0 text-calendar-chip" : "text-calendar-title")}
      >
        {item.end === null ? (
          task ? (
            <TaskChipText item={item} />
          ) : (
            <ChipText item={item} />
          )
        ) : (
          <>
            <span className="flex w-full min-w-0 items-center gap-inline">
              <span className="min-w-0 flex-1 truncate max-md:text-clip">{item.title}</span>
              {item.routine && <CalendarRangeIcon aria-hidden data-slot="routine-mark" className="size-calendar-routine-mark shrink-0 text-muted-foreground" />}
            </span>
            {item.at && <ItemClock start={item.at} end={item.end} timeZone={parts.timeZone} />}
          </>
        )}
      </ItemButton>
      {task && !item.ahead && (
        <span
          data-slot="calendar-tick"
          data-pinned={place.pin ? "" : undefined}
          data-past={past ? "" : undefined}
          style={placeStyle(place)}
          className="pointer-events-none absolute flex items-center border border-transparent py-calendar-item-y data-past:not-data-pinned:opacity-past"
        >
          <TaskTick task={tickableOf(item)} />
        </span>
      )}
      {ends && chosen && (
        <BlockHandle
          item={item}
          place={place}
          onTap={() => {
            if (button.current) parts.onOpen(item, button.current);
          }}
        />
      )}
    </>
  );
}

function BlockHandle({ item, place, onTap }: { item: DatedItem; place: Omit<Placed, "item">; onTap: () => void }) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a tap on the touch handle opens its Block, as a tap on the Block does; the Block's own button is the keyboard's way.
    // biome-ignore lint/a11y/useKeyWithClickEvents: the handle is hidden from the keyboard and screen readers, and its Block's button opens the same panel by keyboard.
    <span
      aria-hidden
      data-slot="calendar-handle"
      {...grip}
      data-item-id={pieceKey(item)}
      style={
        {
          ...spanStyle(place),
          "--handle-above": `min(var(--spacing-calendar-handle-above), ${percent((place.span.bottom - place.span.top) / 2)})`,
          top: `calc(${percent(place.span.bottom)} - var(--handle-above))`,
        } as CSSProperties
      }
      onClick={(event) => {
        event.stopPropagation();
        onTap();
      }}
      className="absolute z-10 pointer-fine:hidden"
    />
  );
}

type ItemButtonProps = Omit<ComponentProps<"button">, "type" | "onClick"> & { item: DatedItem; selected: boolean; parts: ItemParts };

function ItemButton({ item, selected, parts, className, style, ...props }: ItemButtonProps) {
  const hex = parts.hexOf(item.color);
  const tinted = hex !== undefined;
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
      className={cn(itemLook, "hover:border-control-edge hover:[--tint-edge:var(--control-edge)] data-past:not-data-selected:opacity-past", className)}
      {...props}
    />
  );
}

function ItemClock({ start, end, timeZone }: { start: string; end: string; timeZone: string }) {
  return (
    <span data-slot="calendar-item-time" className={timeLook}>
      <span data-clock="long">{formatClockRange(start, end, timeZone)}</span>
      <span data-clock="short">{formatShortClockRange(start, end, timeZone)}</span>
    </span>
  );
}

function ChipText({ item }: { item: DatedItem }) {
  const Icon = entityLooks[item.type as EntitySlug]?.icon;
  return (
    <>
      {Icon && <Icon aria-hidden className="size-icon shrink-0 text-muted-foreground max-md:hidden" />}
      <span className={cn("min-w-0 truncate", item.done && "text-faint line-through")}>{item.title}</span>
    </>
  );
}

function TaskChipText({ item }: { item: DatedItem }) {
  const { done } = useShownDone(tickableOf(item));
  return (
    <>
      {item.ahead ? <RepeatIcon aria-hidden className="size-icon shrink-0 text-muted-foreground max-md:hidden" /> : <span aria-hidden data-slot="tick-space" className="size-control-icon shrink-0" />}
      <span className={cn("min-w-0 truncate", done && !item.ahead && "text-faint line-through")}>{item.title}</span>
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
