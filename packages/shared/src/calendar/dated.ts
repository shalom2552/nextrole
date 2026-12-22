import { copy } from "../copy/index.js";
import { type DoneRule, isStoredField, type SeriesFields } from "../entity-types.js";
import type { ResolvedEntityType, ResolvedField } from "../fields/custom-fields.js";
import { dayOnlyAt, dueAt } from "../fields/day-time.js";
import { toDoOrder } from "../fields/due.js";
import { type Reminder, readReminder, reminderOf } from "../fields/reminder.js";
import { dayNumber, daysAfter, type WeekStart } from "../days.js";
import { datesBetween, reminderDay } from "../fields/repeat.js";
import { isCalendarDay } from "../fields/values.js";
import type { EntitySlug } from "../registry.js";
import { zonedDay, zonedInstant } from "../zone.js";

export const datedPath = "/api/dated";

export interface DatedRange {
  from: string;
  to: string;
  timeZone: string;
  weekStart: WeekStart;
}

export interface DatedItem {
  type: EntitySlug;
  id: string;
  title: string;
  field: string;
  day: string;
  at: string | null;
  end: string | null;
  color: string | null;
  allDay?: true;
  done?: true;
  made?: string;
  occurrence?: string;
  series?: string;
  rule?: Reminder;
  ahead?: true;
  routine?: true;
  linked?: DatedLinked;
}

export interface DatedLinked {
  title: string;
  more: number;
}

export type UnnamedDatedItem = Omit<DatedItem, "title" | "linked">;

export interface DatedAnswer {
  items: DatedItem[];
}

export const datedDays = ({ from, to }: Pick<DatedRange, "from" | "to">) => dayNumber(to) - dayNumber(from) + 1;

export const datedQuery = (range: DatedRange) => `${datedPath}?${new URLSearchParams({ ...range })}`;

export interface DatedFields {
  type: EntitySlug;
  dates: ResolvedField[];
  end: ResolvedField | undefined;
  color: ResolvedField | undefined;
  done: DoneRule | undefined;
  series: SeriesFields | undefined;
  links: ResolvedField | undefined;
  reads: ResolvedField[];
}

const isBuiltIn = (field: ResolvedField) => field.custom === null && isStoredField(field);

const isDated = (field: ResolvedField) => (field.custom === null ? isStoredField(field) && (field.role === "start" || field.role === "due") : field.kind === "date" && field.custom.showOnCalendar);

export function datedFieldsOf(type: ResolvedEntityType): DatedFields {
  const dates = type.fields.filter(isDated);
  const end = type.fields.find((field) => isBuiltIn(field) && field.role === "end");
  const color = type.fields.find((field) => isBuiltIn(field) && field.kind === "singleOption" && field.list === "palette");
  const doneReads = type.fields.filter((field) => field.custom === null && type.done?.reads.includes(field.key));
  const series = type.series;
  const seriesKeys: string[] = series ? [series.link, series.day, series.skipped, series.routine] : [];
  const seriesReads = type.fields.filter((field) => field.custom === null && seriesKeys.includes(field.key));
  const links = type.fields.find((field) => field.custom === null && field.kind === "recordLinks" && field.internal !== true);
  const reads = [...new Set([...dates, end, color, ...doneReads, ...seriesReads].filter((field) => field !== undefined))];
  return { type: type.slug as EntitySlug, dates, end, color, done: type.done, series, links, reads };
}

const isAllDay = (field: ResolvedField) => field.kind === "reminder" && field.allDay === true;

export interface DatedGroup {
  key: string;
  label: string;
  fields: readonly { type: EntitySlug; field: string }[];
}

export function datedGroups(types: readonly ResolvedEntityType[]): DatedGroup[] {
  const groups = new Map<string, { label: string; custom: string | null; fields: { type: EntitySlug; field: string }[] }>();
  for (const type of types) {
    for (const field of type.fields.filter(isDated)) {
      const builtIn = field.custom === null;
      const group = groups.get(field.key) ?? { label: builtIn ? (field.calendarNoun?.title.many ?? field.label) : field.label, custom: builtIn ? null : type.labels.title.one, fields: [] };
      group.fields.push({ type: type.slug as EntitySlug, field: field.key });
      groups.set(field.key, group);
    }
  }
  const labels = [...groups.values()].map((group) => group.label.toLowerCase());
  const clashes = (label: string) => labels.filter((other) => other === label.toLowerCase()).length > 1;
  return [...groups].map(([key, { label, custom, fields }]) => ({ key, label: custom !== null && clashes(label) ? copy.calendar.ofType(custom, label) : label, fields }));
}

export const datedGroupOf = (item: Pick<DatedItem, "type" | "field">, groups: readonly DatedGroup[]) =>
  groups.find((group) => group.fields.some((field) => field.type === item.type && field.field === item.field));

export function datedBounds({ from, to, timeZone }: Pick<DatedRange, "from" | "to" | "timeZone">): { start: string; end: string } {
  return { start: zonedInstant(from, "00:00", timeZone), end: zonedInstant(daysAfter(to, 1), "00:00", timeZone) };
}

export function isIsoInstant(value: unknown): value is string {
  return typeof value === "string" && isCalendarDay(value.slice(0, 10)) && value[10] === "T" && !Number.isNaN(Date.parse(value));
}

function dateWhen(value: unknown, dayOnly: boolean, timeZone: string): Reminder | null {
  if (typeof value !== "string") return null;
  const day = value.slice(0, 10);
  if (!isCalendarDay(day)) return null;
  if (value === day) return reminderOf({ at: dayOnlyAt(day), timed: false }, "never");
  if (!isIsoInstant(value)) return null;
  const at = Date.parse(value);
  if (dayOnly) return reminderOf({ at: dayOnlyAt(zonedDay(new Date(at), timeZone)), timed: false }, "never");
  return reminderOf({ at: new Date(at).toISOString(), timed: true }, "never");
}

function whenOf(field: ResolvedField, value: unknown, timeZone: string): Reminder | null {
  if (field.kind === "date") return dateWhen(value, field.dayOnly === true, timeZone);
  const reminder = readReminder(value);
  return reminder && !Number.isNaN(Date.parse(reminder.at)) ? reminder : null;
}

const datesIn = (when: Reminder, { from, to, timeZone, weekStart }: DatedRange, lasting: boolean) =>
  when.repeat === "never" ? [dueAt(when, timeZone)] : datesBetween(when, lasting ? daysAfter(from, -1) : from, to, timeZone, weekStart);

interface DatedRecord {
  id: string;
  values: Readonly<Record<string, unknown>>;
}

interface SeriesPart {
  series: string;
  day: string;
  skipped: boolean;
}

function partOf({ series }: DatedFields, { values }: DatedRecord): SeriesPart | null {
  if (!series) return null;
  const [link, day] = [values[series.link], values[series.day]];
  return typeof link === "string" && typeof day === "string" ? { series: link, day, skipped: values[series.skipped] === true } : null;
}

const occurrenceKey = (series: string, day: string) => `${series} ${day}`;

export function withParts<Item extends UnnamedDatedItem>(dated: DatedFields, records: readonly DatedRecord[], items: readonly Item[]): Item[] {
  const named = new Set(
    records.flatMap((record) => {
      const part = partOf(dated, record);
      return part ? [occurrenceKey(part.series, part.day)] : [];
    }),
  );
  return items.filter((item) => item.series !== undefined || item.occurrence === undefined || !named.has(occurrenceKey(item.id, item.occurrence)));
}

export const datedColor = ({ color }: DatedFields, record: DatedRecord): string | null => {
  const value = color && record.values[color.key];
  return typeof value === "string" ? value : null;
};

const isDoneField = (dated: DatedFields, field: ResolvedField) => field.kind === "reminder" && dated.done !== undefined;

const repeatsDue = (dated: DatedFields, field: ResolvedField, when: Reminder) => isDoneField(dated, field) && when.repeat !== "never";

const isDone = (dated: DatedFields, field: ResolvedField, record: DatedRecord) => isDoneField(dated, field) && (dated.done?.is(record.values) ?? false);

export function linkHolder({ links, series }: DatedFields, item: Pick<UnnamedDatedItem, "id" | "series" | "routine">): string | null {
  if (!links) return null;
  return item.series !== undefined && !item.routine && series?.whole.includes(links.key) ? item.series : item.id;
}

const marks = (allDay: boolean, done: boolean) => ({ ...(allDay && { allDay: true as const }), ...(done && { done: true as const }) });

export function datedItemsOf(dated: DatedFields, record: DatedRecord, range: DatedRange, today?: string): UnnamedDatedItem[] {
  const { type, dates, end: endField } = dated;
  const part = partOf(dated, record);
  if (part?.skipped) return [];
  const ends = endField && whenOf(endField, record.values[endField.key], range.timeZone);
  const color = datedColor(dated, record);
  const routine = dated.series !== undefined && record.values[dated.series.routine] === true && { routine: true as const };
  return dates.flatMap((field) => {
    const when = whenOf(field, record.values[field.key], range.timeZone);
    if (when === null) return [];
    const length = ends && field.role === "start" ? Date.parse(ends.at) - Date.parse(when.at) : null;
    const allDay = isAllDay(field);
    const done = isDone(dated, field, record);
    const repeating = dated.series !== undefined && when.repeat !== "never";
    const moves = repeatsDue(dated, field, when);
    const stored = moves ? reminderDay(when, range.timeZone) : "";
    const after = today !== undefined && today > stored ? today : stored;
    return datesIn(when, range, length !== null).flatMap((at) => {
      const day = zonedDay(new Date(at), range.timeZone);
      const end = length === null ? null : new Date(Date.parse(at) + length).toISOString();
      const before = day < range.from;
      if (day > range.to || (before && (end === null || Date.parse(end) <= Date.parse(datedBounds(range).start)))) return [];
      const ahead = moves && !done && day > after;
      if (moves && day !== stored && !ahead) return [];
      const named = part ? { occurrence: part.day, series: part.series } : repeating && { occurrence: day };
      const own = ahead ? { ahead: true as const } : moves && { rule: when };
      return [{ type, id: record.id, field: field.key, day: before ? range.from : day, at: when.timed ? at : null, end, color, ...marks(allDay, done), ...named, ...own, ...routine }];
    });
  });
}

export function datedItemsForField<Record extends DatedRecord & { createdAt?: string }>(
  type: ResolvedEntityType,
  field: ResolvedField,
  records: readonly Record[],
  range: DatedRange,
  today: string,
  titleOf: (record: Record) => string,
): DatedItem[] {
  const dated: DatedFields = { ...datedFieldsOf(type), dates: [field], end: undefined, series: undefined };
  return records.flatMap((record) => {
    const title = titleOf(record);
    return datedItemsOf(dated, record, range, today).map((item) => ({
      ...item,
      title,
      ...(record.createdAt !== undefined && { made: record.createdAt }),
    }));
  });
}

const toDoOf = (item: UnnamedDatedItem) => ({ at: item.at ?? dayOnlyAt(item.day), timed: item.at !== null, made: item.made });

export function datedDueOrder(timeZone: string) {
  const toDo = toDoOrder(timeZone);
  return (a: UnnamedDatedItem, b: UnnamedDatedItem) => Number(a.done === true) - Number(b.done === true) || toDo(toDoOf(a), toDoOf(b));
}

export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function datedOrder(a: UnnamedDatedItem, b: UnnamedDatedItem): number {
  return (
    byText(a.day, b.day) || Number(a.at !== null) - Number(b.at !== null) || Date.parse(a.at ?? "") - Date.parse(b.at ?? "") || byText(a.type, b.type) || byText(a.field, b.field) || byText(a.id, b.id)
  );
}
