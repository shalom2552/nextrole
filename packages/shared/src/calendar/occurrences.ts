import { copy } from "../copy/index.js";
import { dayNumber, daysAfter, type WeekStart } from "../days.js";
import type { EntityType, FieldDefinition, SeriesFields } from "../entity-types.js";
import type { EntityValues } from "../fields/entity-values.js";
import { type Reminder, readReminder, reminderOf } from "../fields/reminder.js";
import { isOccurrence, movedRule, onItsDays, reminderDay, reminderOn, sameRule } from "../fields/repeat.js";
import { emptyFieldValue, isEmptyValue } from "../fields/values.js";

export const occurrenceScopes = ["day", "after", "all"] as const;

export type OccurrenceScope = (typeof occurrenceScopes)[number];

export const isOccurrenceScope = (value: unknown): value is OccurrenceScope => occurrenceScopes.some((scope) => scope === value);

export const occurrencePath = (slug: string, id: string, day: string) => `/api/entities/${slug}/${id}/days/${day}`;

export const occurrenceDeletePath = (slug: string, id: string, day: string, scope: OccurrenceScope, timeZone: string, weekStart: WeekStart) =>
  `${occurrencePath(slug, id, day)}?${new URLSearchParams({ scope, timeZone, weekStart })}`;

export interface OccurrenceChange {
  scope: OccurrenceScope;
  values: EntityValues;
  whole?: EntityValues;
  timeZone: string;
  weekStart: WeekStart;
}

type Values = Readonly<Record<string, unknown>>;

interface Stored {
  id: string;
  values: Values;
}

export interface Occurrence {
  series: Stored;
  part: Stored | null;
  day: string;
  today: string;
  timeZone: string;
  weekStart: WeekStart;
}

export type OccurrenceWrite =
  | { kind: "part"; values: EntityValues; series?: EntityValues }
  | { kind: "cut"; series: EntityValues; from: string; next: EntityValues | null }
  | { kind: "series"; series: EntityValues; part: (values: Values) => EntityValues | null }
  | { kind: "detach"; skip: EntityValues; own: EntityValues }
  | { kind: "clear"; values: EntityValues }
  | { kind: "none" }
  | { kind: "delete" };

export interface OccurrenceRefusal {
  status: 400 | 409;
  message: string;
}

interface SeriesShape {
  keys: SeriesFields;
  start: FieldDefinition;
  end: FieldDefinition | undefined;
}

export function seriesShapeOf(type: EntityType): SeriesShape {
  const start = type.fields.find((field) => field.kind === "reminder" && field.role === "start");
  if (!type.series || !start) throw new Error(`${type.slug} has no series to change a day of`);
  return { keys: type.series, start, end: type.fields.find((field) => field.role === "end") };
}

const words = copy.server.occurrences;

const refused = (status: OccurrenceRefusal["status"], message: string): OccurrenceRefusal => ({ status, message });

function withoutSeries({ keys }: SeriesShape, values: EntityValues): EntityValues {
  const { [keys.link]: _link, [keys.day]: _day, [keys.skipped]: _skipped, [keys.notesCleared]: _cleared, ...rest } = values;
  return rest;
}

const partOf = ({ keys }: SeriesShape, series: string, day: string, skipped: boolean, routine = false) => ({
  [keys.link]: series,
  [keys.day]: day,
  [keys.skipped]: skipped,
  [keys.routine]: routine,
});

const splitWhole = ({ keys }: SeriesShape, values: EntityValues) => {
  const pick = (whole: boolean): EntityValues => Object.fromEntries(Object.entries(values).filter(([key]) => keys.whole.includes(key) === whole));
  return { whole: pick(true), scoped: pick(false) };
};

export const holdsWhole = ({ whole }: Pick<SeriesFields, "whole">, values: Values) => whole.some((key) => !isEmptyValue(values[key]));

const emptyWhole = (type: EntityType, { keys }: SeriesShape): EntityValues => ({
  ...Object.fromEntries(type.fields.filter((field) => keys.whole.includes(field.key)).map((field) => [field.key, emptyFieldValue(field)])),
  [keys.notesCleared]: false,
});

export const dayNotes = ({ notes, notesCleared }: Pick<SeriesFields, "notes" | "notesCleared">, part: Values, series: Values): unknown =>
  part[notesCleared] === true || !isEmptyValue(part[notes]) ? part[notes] : series[notes];

const ownNotes = ({ notes, notesCleared }: SeriesFields, shown: unknown, shared: unknown): EntityValues =>
  same(shown, shared) ? { [notes]: null, [notesCleared]: false } : { [notes]: shown ?? null, [notesCleared]: isEmptyValue(shown) };

function timesOf({ start, end }: SeriesShape, base: Values, moved: Reminder, edits: EntityValues, from: Reminder = moved): EntityValues {
  if (!end) return { [start.key]: moved };
  const sent = edits[end.key];
  if (sent !== undefined && typeof sent !== "string") return { [start.key]: moved, [end.key]: sent };
  const was = readReminder(base[start.key]);
  const ended = base[end.key];
  const length = sent !== undefined ? Date.parse(sent) - Date.parse(from.at) : was && typeof ended === "string" ? Date.parse(ended) - Date.parse(was.at) : 0;
  return { [start.key]: moved, [end.key]: new Date(Date.parse(moved.at) + length).toISOString() };
}

function occurrenceValues(shape: SeriesShape, values: Values, rule: Reminder, day: string, timeZone: string): EntityValues {
  return { ...values, ...timesOf(shape, values, reminderOn(rule, day, timeZone), {}) };
}

const once = (reminder: Reminder) => reminderOf(reminder, "never");

export function occurrenceOn(type: EntityType, values: Values, day: string, timeZone: string): EntityValues | null {
  const shape = seriesShapeOf(type);
  const rule = readReminder(values[shape.start.key]);
  return rule && occurrenceValues(shape, values, rule, day, timeZone);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function allDays(
  shape: SeriesShape,
  series: Values,
  rule: Reminder,
  day: string,
  { timeZone, weekStart }: Pick<Occurrence, "timeZone" | "weekStart">,
  edits: EntityValues,
  sent: Reminder | null,
  occurrence: EntityValues,
): OccurrenceWrite {
  const { keys, start, end } = shape;
  const shown = occurrence[start.key] as Reminder;
  const moved = sent ?? shown;
  const first = reminderDay(rule, timeZone);
  const by = dayNumber(reminderDay(moved, timeZone)) - dayNumber(day);
  const startAt = { at: reminderOn(moved, daysAfter(first, by), timeZone).at, timed: moved.timed };
  const next = sent === null ? rule : sameRule(sent, rule) ? movedRule(rule, first, startAt, timeZone) : onItsDays(reminderOf(startAt, sent.repeat, sent), timeZone, weekStart);
  const times = sent === null && (!end || edits[end.key] === undefined) ? {} : timesOf(shape, occurrence, next, edits, moved);
  const carried = Object.keys(edits).filter((key) => key !== start.key && key !== end?.key && !keys.whole.includes(key));
  const changed = { ...series, ...edits, ...times };
  return {
    kind: "series",
    series: { ...edits, ...times },
    part: (values) => {
      const partDay = values[keys.day];
      if (typeof partDay !== "string" || !isOccurrence(next, partDay, timeZone, weekStart)) return null;
      const own = Object.fromEntries(carried.filter((key) => same(values[key], series[key])).map((key) => [key, edits[key]]));
      if (Object.keys(times).length === 0 || !sameTimes(shape, values, occurrenceValues(shape, series, rule, partDay, timeZone))) return own;
      const now = occurrenceValues(shape, changed, next, partDay, timeZone);
      return { ...own, [start.key]: once(now[start.key] as Reminder), ...(end && { [end.key]: now[end.key] }) };
    },
  };
}

function detached(shape: SeriesShape, values: Values, edits: EntityValues, sent: Reminder | null, skip: EntityValues): OccurrenceWrite {
  const { keys, start } = shape;
  const base = withoutSeries(shape, values);
  const own = { ...base, ...edits, ...timesOf(shape, base, once(sent ?? (readReminder(base[start.key]) as Reminder)), edits) };
  const changed = !sameTimes(shape, own, base) || Object.keys(edits).some((key) => key !== start.key && !same(edits[key], base[key]));
  if (!changed) return { kind: "none" };
  return { kind: "detach", skip, own: { ...own, [keys.link]: null, [keys.day]: null, [keys.skipped]: false, [keys.routine]: false, [keys.notesCleared]: false } };
}

function sameTimes({ start, end }: SeriesShape, part: Values, series: EntityValues): boolean {
  const own = readReminder(part[start.key]);
  const planned = readReminder(series[start.key]);
  if (!own || !planned || own.timed !== planned.timed || Date.parse(own.at) !== Date.parse(planned.at)) return false;
  return !end || Date.parse(String(part[end.key])) === Date.parse(String(series[end.key]));
}

export function occurrenceWrite(
  type: EntityType,
  { series, part, day, today, timeZone, weekStart }: Occurrence,
  scope: OccurrenceScope,
  given: EntityValues | null,
  wholeGiven?: EntityValues | null,
): OccurrenceWrite | OccurrenceRefusal {
  const shape = seriesShapeOf(type);
  const { keys, start } = shape;
  const rule = readReminder(series.values[start.key]);
  if (!rule || !isOccurrence(rule, day, timeZone, weekStart)) return refused(400, words.notOccurrenceError);
  if (part?.values[keys.skipped] === true) return refused(409, words.deletedError);
  const edits = given && withoutSeries(shape, given);
  const wholeEdits = wholeGiven && Object.keys(wholeGiven).length > 0 ? withoutSeries(shape, wholeGiven) : null;
  const sent = edits && Object.hasOwn(edits, start.key) ? readReminder(edits[start.key]) : null;
  const kept = sent === null || sameRule(sent, rule);
  const occurrence = occurrenceValues(shape, series.values, rule, day, timeZone);
  const routine = series.values[keys.routine] === true;
  if (routine && (scope !== "day" || wholeEdits)) return refused(400, words.routineError);
  if (wholeEdits) {
    if (scope !== "day" || edits === null) return refused(400, words.scopeError);
    const nonWhole = type.fields.find((field) => !keys.whole.includes(field.key) && Object.hasOwn(wholeEdits, field.key));
    if (nonWhole) return refused(400, words.wholeOnlyError(nonWhole.label));
  }
  if (scope === "day") {
    if (!kept && sent?.repeat !== "never") return refused(400, words.repeatError);
    const shown = part ? { ...part.values, [keys.remind]: series.values[keys.remind], ...(routine && { [keys.notes]: dayNotes(keys, part.values, series.values) }) } : occurrence;
    const whole = !routine && edits && type.fields.find((field) => keys.whole.includes(field.key) && Object.hasOwn(edits, field.key));
    if (whole) return refused(400, words.wholeError(whole.label));
    const base = splitWhole(shape, shown).scoped;
    const planned = once(readReminder(base[start.key]) as Reminder);
    const cleared = routine ? emptyWhole(type, shape) : {};
    if (routine && edits !== null) {
      const editKeys = Object.keys(edits);
      if (editKeys.length > 0 && editKeys.every((key) => keys.whole.includes(key))) {
        const remind = type.fields.find((field) => field.key === keys.remind && Object.hasOwn(edits, field.key));
        if (remind) return refused(400, words.wholeError(remind.label));
        if (!editKeys.some((key) => !same(edits[key], shown[key]))) return { kind: "none" };
        const next = { ...shown, ...edits };
        const notes = ownNotes(keys, next[keys.notes], series.values[keys.notes]);
        const own = { ...next, ...notes, [keys.remind]: null };
        if (part && !holdsWhole(keys, own) && notes[keys.notesCleared] !== true) return { kind: "clear", values: { ...edits, ...notes } };
        return { kind: "part", values: { ...own, ...timesOf(shape, base, planned, {}), ...partOf(shape, series.id, day, false, true) } };
      }
      return detached(shape, shown, edits, sent, { ...base, ...cleared, ...timesOf(shape, base, planned, {}), ...partOf(shape, series.id, day, true) });
    }
    return {
      kind: "part",
      values: { ...base, ...cleared, ...edits, ...timesOf(shape, base, sent ? once(sent) : planned, edits ?? {}), ...partOf(shape, series.id, day, edits === null) },
      ...(wholeEdits && { series: wholeEdits }),
    };
  }
  if (scope === "all") return edits === null ? { kind: "delete" } : allDays(shape, series.values, rule, day, { timeZone, weekStart }, edits, sent, occurrence);
  if (day < today) return refused(409, words.pastError);
  const first = reminderDay(rule, timeZone) === day;
  const ended = { [start.key]: reminderOf(rule, rule.repeat, { ...rule, until: daysAfter(day, -1) }) };
  if (edits === null) return first ? { kind: "delete" } : { kind: "cut", series: ended, from: day, next: null };
  const moved = sent === null ? (occurrence[start.key] as Reminder) : kept ? movedRule(rule, day, sent, timeZone) : onItsDays(sent, timeZone, weekStart);
  const times = timesOf(shape, occurrence, moved, edits, sent ?? moved);
  if (first) return { kind: "cut", series: { ...edits, ...times }, from: day, next: null };
  return { kind: "cut", series: { ...ended, ...splitWhole(shape, edits).whole }, from: day, next: { ...occurrence, ...edits, ...times, [keys.link]: null, [keys.day]: null, [keys.skipped]: false } };
}

export const isOccurrenceRefusal = (write: OccurrenceWrite | OccurrenceRefusal): write is OccurrenceRefusal => "status" in write;
