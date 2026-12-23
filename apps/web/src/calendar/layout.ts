import {
  type BlockTimes,
  byText,
  type DatedItem,
  datedDueOrder,
  dayNumber,
  daysAfter,
  type ExternalCalendarEvent,
  isBlockItem,
  localDay,
  minuteMs,
  minutesInDay,
  taskType,
  wallInstant,
  zonedWall,
} from "@nextrole/shared";
import { byTitle } from "../api/cache";

export interface Span {
  day: string;
  top: number;
  bottom: number;
}

export interface Placed {
  item: DatedItem;
  span: Span;
  lane: number;
  lanes: number;
  pin: Pin | null;
  chipFrom: number | null;
  continues: boolean;
  ends: boolean;
}

export interface Pin {
  top: number;
  slot: number;
}

type Piece = Omit<Placed, "lane" | "lanes" | "pin" | "chipFrom">;

export const shortestMinutes = 30;

const chipShare = 0.4;
const chipLeastRems = 3.5;

export const chipCap = (column: number, rem: number) => (rem > 0 ? Math.floor((column * chipShare) / (chipLeastRems * rem)) : Number.POSITIVE_INFINITY);

export const chipsFit = (column: number, rem: number, lanes = 1) => lanes <= chipCap(column, rem);

export const chipLanes = (timed: ReadonlyMap<string, readonly Placed[]>) => Math.max(1, ...[...timed.values()].flatMap((placed) => placed.filter(({ pin }) => pin !== null).map(({ lanes }) => lanes)));

export const pieceKey = (item: Pick<DatedItem, "id" | "series" | "occurrence">) => (item.occurrence === undefined ? item.id : `${item.series ?? item.id}:${item.occurrence}`);

export const itemKey = (item: DatedItem) => `${item.type}:${pieceKey(item)}:${item.field}`;

const draftMinutes = 60;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

const byName = (a: DatedItem, b: DatedItem) => byTitle(a.title, b.title) || byText(a.title, b.title) || byText(a.type, b.type) || byText(a.field, b.field) || byText(a.id, b.id);

const byPlace = (a: Piece, b: Piece) => a.span.top - b.span.top || byName(a.item, b.item);

const cut = (top: number, minutes: number) => Math.min(minutesInDay, top + Math.max(1, Math.ceil(minutes)));

const timeOf = (iso: string | null) => (iso === null ? Number.NaN : Date.parse(iso));

interface RawPiece {
  span: Span;
  continues: boolean;
  ends: boolean;
}

function sliceSpan(startIso: string, endIso: string | null, days: readonly string[], timeZone: string, shortest: number, requireEnd = false): RawPiece[] {
  const at = timeOf(startIso);
  if (Number.isNaN(at)) return [];
  const end = timeOf(endIso);
  if (requireEnd && (Number.isNaN(end) || end <= at)) return [];
  const start = zonedWall(startIso, timeZone);
  const last = endIso !== null && end > at ? zonedWall(endIso, timeZone) : null;
  if (last === null || last.day <= start.day) {
    const bottom = last === null ? cut(start.minutes, shortest) : last.day === start.day && last.minutes > start.minutes ? last.minutes : cut(start.minutes, (end - at) / minuteMs);
    if (requireEnd && bottom <= start.minutes) return [];
    return [{ span: { day: start.day, top: start.minutes, bottom }, continues: false, ends: true }];
  }
  const endDay = last.minutes === 0 ? daysAfter(last.day, -1) : last.day;
  return days
    .filter((day) => day >= start.day && day <= last.day)
    .map((day) => ({ span: { day, top: day === start.day ? start.minutes : 0, bottom: day === last.day ? last.minutes : minutesInDay }, continues: day !== start.day, ends: day === endDay }))
    .filter(({ span }) => span.bottom > span.top);
}

function piecesOf(item: DatedItem, days: readonly string[], timeZone: string, shortest: number): Piece[] {
  if (item.at === null) return [];
  return sliceSpan(item.at, item.end, days, timeZone, shortest).map((piece) => ({ item, ...piece }));
}

const drawnEnd = ({ span }: { span: Span }, shortest: number) => Math.max(span.bottom, span.top + shortest);

function assignLanes<T extends { span: Span }>(pieces: readonly T[], shortest: number): Array<T & { lane: number; lanes: number }> {
  const placed: Array<T & { lane: number; lanes: number }> = [];
  const ends: number[] = [];
  let first = 0;
  let reach = 0;
  const close = () => {
    for (const done of placed.slice(first)) done.lanes = ends.length;
  };
  for (const piece of pieces) {
    if (piece.span.top >= reach) {
      close();
      first = placed.length;
      ends.length = 0;
    }
    const free = ends.findIndex((end) => end <= piece.span.top);
    const lane = free === -1 ? ends.length : free;
    const end = drawnEnd(piece, shortest);
    ends[lane] = end;
    reach = Math.max(reach, end);
    placed.push({ ...piece, lane, lanes: 0 });
  }
  close();
  return placed;
}

function inLanes(pieces: readonly Piece[], shortest: number): Placed[] {
  return assignLanes(pieces, shortest).map((piece) => ({ ...piece, pin: null, chipFrom: null }));
}

const isLine = (piece: Piece) => piece.item.end === null;

const meets = (a: Piece, b: Piece, shortest: number) => a.span.top < drawnEnd(b, shortest) && b.span.top < drawnEnd(a, shortest);

const inner = (spans: readonly Placed[]) => spans.reduce<Placed | undefined>((best, span) => (best === undefined || span.lane > best.lane ? span : best), undefined);

function hostOf(spans: readonly Placed[], line: Piece, shortest: number) {
  const met = spans.filter((span) => meets(span, line, shortest));
  return inner(met.filter(({ span }) => span.top <= line.span.top && line.span.top < span.bottom)) ?? inner(met);
}

type SpanEntry = ({ kind: "item"; piece: Piece } | { kind: "busy"; piece: BusyPiece }) & { span: Span };

const bySpanEntry = (a: SpanEntry, b: SpanEntry) =>
  a.span.top - b.span.top ||
  (a.kind !== b.kind
    ? a.kind === "item"
      ? -1
      : 1
    : a.kind === "item" && b.kind === "item"
      ? byName(a.piece.item, b.piece.item)
      : a.kind === "busy" && b.kind === "busy"
        ? byBusyPlace(a.piece, b.piece)
        : 0);

function placeDay(pieces: readonly Piece[], busyPieces: readonly BusyPiece[], shortest: number, chipMinutes: number): { items: Placed[]; busy: PlacedBusy[] } {
  const sorted = pieces.toSorted(byPlace);
  const spanEntries: SpanEntry[] = [
    ...sorted.filter((piece) => !isLine(piece)).map((piece) => ({ kind: "item" as const, piece, span: piece.span })),
    ...busyPieces.map((piece) => ({ kind: "busy" as const, piece, span: piece.span })),
  ].sort(bySpanEntry);
  const laned = assignLanes(spanEntries, shortest);
  const spans: Placed[] = [];
  const busy: PlacedBusy[] = [];
  for (const entry of laned) {
    if (entry.kind === "item") spans.push({ ...entry.piece, lane: entry.lane, lanes: entry.lanes, pin: null, chipFrom: null });
    else busy.push({ ...entry.piece, lane: entry.lane, lanes: entry.lanes });
  }
  const pinned: Placed[] = [];
  const free: Piece[] = [];
  const stacks = new Map<Placed, Pin>();
  for (const line of sorted.filter(isLine)) {
    const host = hostOf(spans, line, shortest);
    if (host === undefined) {
      free.push(line);
      continue;
    }
    const stack = stacks.get(host);
    const pin = stack && line.span.top < stack.top + (stack.slot + 1) * chipMinutes ? { top: stack.top, slot: stack.slot + 1 } : { top: line.span.top, slot: 0 };
    stacks.set(host, pin);
    const top = pin.top + pin.slot * chipMinutes;
    for (const span of spans) if (span === host || (span.lane === host.lane && span.span.top < top + chipMinutes && top < drawnEnd(span, shortest))) span.chipFrom ??= top - span.span.top;
    pinned.push({ ...line, lane: host.lane, lanes: host.lanes, pin, chipFrom: null });
  }
  return { items: [...spans, ...pinned, ...inLanes(free, shortest)].sort(byPlace), busy };
}

export function placeSchedule(
  items: readonly DatedItem[],
  external: readonly ExternalCalendarEvent[],
  days: readonly string[],
  timeZone: string,
  shortest: number,
  chipMinutes = shortest,
  least = shortest,
): { timed: ReadonlyMap<string, Placed[]>; busy: ReadonlyMap<string, PlacedBusy[]> } {
  const itemPieces = new Map(days.map((day) => [day, [] as Piece[]]));
  const busyPieces = new Map(days.map((day) => [day, [] as BusyPiece[]]));
  for (const item of items) for (const piece of piecesOf(item, days, timeZone, shortest)) itemPieces.get(piece.span.day)?.push(piece);
  for (const event of external) for (const piece of busyPiecesOf(event, days, timeZone)) busyPieces.get(piece.span.day)?.push(piece);
  const timed = new Map<string, Placed[]>();
  const busy = new Map<string, PlacedBusy[]>();
  const minSpan = Math.max(shortest, least);
  const minChip = Math.max(shortest, chipMinutes);
  for (const day of days) {
    const placed = placeDay(itemPieces.get(day) ?? [], busyPieces.get(day) ?? [], minSpan, minChip);
    timed.set(day, placed.items);
    busy.set(day, placed.busy);
  }
  return { timed, busy };
}

export function placeTimed(items: readonly DatedItem[], days: readonly string[], timeZone: string, shortest: number, chipMinutes = shortest, least = shortest): ReadonlyMap<string, Placed[]> {
  return placeSchedule(items, [], days, timeZone, shortest, chipMinutes, least).timed;
}

function allDayOrder(timeZone: string): (a: DatedItem, b: DatedItem) => number {
  const toDo = datedDueOrder(timeZone);
  return (a, b) => toDo(a, b) || byName(a, b);
}

export interface HeadDay {
  chips: DatedItem[];
  tasks: DatedItem[];
}

function byDayOf(items: readonly DatedItem[], days: readonly string[], timeZone: string): ReadonlyMap<string, HeadDay> {
  const byDay = new Map<string, HeadDay>(days.map((day) => [day, { chips: [], tasks: [] }]));
  for (const item of items) {
    const day = byDay.get(item.day);
    (item.type === taskType.slug ? day?.tasks : day?.chips)?.push(item);
  }
  const order = allDayOrder(timeZone);
  for (const { chips, tasks } of byDay.values()) {
    chips.sort(order);
    tasks.sort(order);
  }
  return byDay;
}

export function headDays(items: readonly DatedItem[], days: readonly string[], timeZone: string, overBlocks = false): ReadonlyMap<string, HeadDay> {
  const pinned = new Set(overBlocks ? [...placeTimed(items, days, timeZone, shortestMinutes).values()].flatMap((placed) => placed.flatMap(({ item, pin }) => (pin ? [item] : []))) : []);
  return byDayOf(
    items.filter((item) => item.at === null || pinned.has(item)),
    days,
    timeZone,
  );
}

export const dayTasks = (items: readonly DatedItem[], days: readonly string[], timeZone: string): ReadonlyMap<string, readonly DatedItem[]> =>
  new Map(
    [
      ...byDayOf(
        items.filter((item) => item.type === taskType.slug),
        days,
        timeZone,
      ),
    ].map(([day, { tasks }]) => [day, tasks]),
  );

export const snapTo = (minutes: number, step: number) => Math.round(minutes / step) * step;

export const minutesAt = (y: number, hour: number) => (hour > 0 ? clamp((y * 60) / hour, 0, minutesInDay) : 0);

export const dayAt = (x: number, width: number, count: number) => (width > 0 ? clamp(Math.floor((x * count) / width), 0, count - 1) : 0);

export function clickSpan(day: string, minutes: number, step: number): Span {
  const top = clamp(Math.floor(minutes / step) * step, 0, minutesInDay - step);
  return { day, top, bottom: Math.min(top + draftMinutes, minutesInDay) };
}

export function nextHourSpan(day: string, minutes: number): Span {
  const top = Math.min(Math.ceil((minutes + 1) / 60) * 60, minutesInDay - draftMinutes);
  return { day, top, bottom: top + draftMinutes };
}

export function spanOf({ start, end }: BlockTimes, timeZone: string): Span {
  const from = zonedWall(start, timeZone);
  const to = zonedWall(end, timeZone);
  return { day: from.day, top: from.minutes, bottom: (dayNumber(to.day) - dayNumber(from.day)) * minutesInDay + to.minutes };
}

export function rangeSpan(day: string, from: number, to: number, step: number): Span {
  const anchor = clamp(Math.floor(from / step) * step, 0, minutesInDay - step);
  const reach = clamp(snapTo(to, step), 0, minutesInDay);
  return reach > anchor ? { day, top: anchor, bottom: reach } : { day, top: reach, bottom: anchor + step };
}

export const grabOf = (start: { day: string; minutes: number }, day: string, minutes: number) => minutes + (dayNumber(day) - dayNumber(start.day)) * minutesInDay - start.minutes;

const later = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * minuteMs).toISOString();

export function moveTimes(times: BlockTimes, day: string, top: number, step: number, timeZone: string): { span: Span; times: BlockTimes } {
  const real = Math.round((Date.parse(times.end) - Date.parse(times.start)) / minuteMs);
  const length = real > 0 ? Math.min(real, minutesInDay) : step;
  const start = wallInstant(day, clamp(snapTo(top, step), 0, minutesInDay - length), timeZone);
  const moved = { start, end: later(start, length) };
  return { span: spanOf(moved, timeZone), times: moved };
}

export function shiftDays(times: BlockTimes, by: number, timeZone: string): BlockTimes {
  const shifted = (at: string) => {
    const wall = zonedWall(at, timeZone);
    return wallInstant(daysAfter(wall.day, by), wall.minutes, timeZone);
  };
  const start = shifted(times.start);
  const end = shifted(times.end);
  return { start, end: Date.parse(end) > Date.parse(start) ? end : later(start, Math.max(1, Math.round((Date.parse(times.end) - Date.parse(times.start)) / minuteMs))) };
}

export function resizeTimes(times: BlockTimes, piece: Span, bottom: number, step: number, timeZone: string): { span: Span; times: BlockTimes } {
  const span = { ...piece, bottom: Math.min(Math.max(snapTo(bottom, step), piece.top + step), minutesInDay) };
  const end = wallInstant(span.day, span.bottom, timeZone);
  return { span, times: { start: times.start, end: Date.parse(end) > Date.parse(times.start) ? end : later(times.start, span.bottom - span.top) } };
}

export function spanTimes(span: Span, timeZone: string): BlockTimes {
  const start = wallInstant(span.day, span.top, timeZone);
  const end = wallInstant(span.day, span.bottom, timeZone);
  if (Date.parse(end) > Date.parse(start)) return { start, end };
  return { start, end: later(start, Math.max(1, span.bottom - span.top)) };
}

const startOf = (item: DatedItem) => (item.at === null ? Number.NEGATIVE_INFINITY : Date.parse(item.at));

export const dayOrder = (a: DatedItem, b: DatedItem) => Number(a.done === true) - Number(b.done === true) || startOf(a) - startOf(b) || a.title.localeCompare(b.title);

const untimed = (item: DatedItem) => item.at === null || item.allDay === true;

export const monthOrder = (a: DatedItem, b: DatedItem) => Number(a.done === true) - Number(b.done === true) || Number(untimed(a)) - Number(untimed(b)) || dayOrder(a, b);

const carried = (item: DatedItem, timeZone: string) => isBlockItem(item) && item.at !== null && (localDay(item.at, timeZone) ?? item.day) < item.day;

export function monthCells(items: readonly DatedItem[], days: readonly string[], timeZone: string): ReadonlyMap<string, DatedItem[]> {
  const cells = new Map(days.map((day) => [day, [] as DatedItem[]]));
  for (const item of items) if (!carried(item, timeZone)) cells.get(item.day)?.push(item);
  for (const list of cells.values()) list.sort(monthOrder);
  return cells;
}

export function cellFit(count: number, rows: number): { shown: number; more: number } {
  if (rows === 0 || count <= rows) return { shown: count, more: 0 };
  const shown = Math.max(rows - 1, 0);
  return { shown, more: count - shown };
}

export function cellPick(items: readonly DatedItem[], rows: number, kept: ReadonlySet<string>): { shown: readonly DatedItem[]; more: number } {
  const { shown, more } = cellFit(items.length, rows);
  if (more === 0) return { shown: items, more };
  const keep = items.filter((item) => kept.has(pieceKey(item))).slice(0, shown);
  const rest = items.filter((item) => !keep.includes(item)).slice(0, shown - keep.length);
  return { shown: items.filter((item) => keep.includes(item) || rest.includes(item)), more };
}

export interface PlacedBusy {
  event: ExternalCalendarEvent;
  span: Span;
  lane: number;
  lanes: number;
  continues: boolean;
  ends: boolean;
}

type BusyPiece = Omit<PlacedBusy, "lane" | "lanes">;

const byBusyPlace = (a: BusyPiece, b: BusyPiece) => a.span.top - b.span.top || byTitle(a.event.title, b.event.title) || byText(a.event.id, b.event.id);

function busyPiecesOf(event: ExternalCalendarEvent, days: readonly string[], timeZone: string): BusyPiece[] {
  if (event.allDay) return [];
  return sliceSpan(event.startAt, event.endAt, days, timeZone, 0, true).map((piece) => ({ event, ...piece }));
}

export function headBusy(events: readonly ExternalCalendarEvent[], days: readonly string[]): ReadonlyMap<string, ExternalCalendarEvent[]> {
  const byDay = new Map(days.map((day) => [day, [] as ExternalCalendarEvent[]]));
  for (const event of events) {
    if (!event.allDay) continue;
    byDay.get(event.day)?.push(event);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => byTitle(a.title, b.title) || byText(a.id, b.id));
  }
  return byDay;
}
