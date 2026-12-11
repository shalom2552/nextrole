import { copy } from "../copy/index.js";
import { daysAfter } from "../days.js";
import { type EntityType, type FieldDefinition, isStoredField, type SeriesFields } from "../entity-types.js";
import type { EntityValues } from "../fields/entity-values.js";
import { type Reminder, readReminder, reminderOf } from "../fields/reminder.js";
import { isOccurrence, reminderDay, reminderOn } from "../fields/repeat.js";

export const occurrenceScopes = ["day", "after"] as const;

export type OccurrenceScope = (typeof occurrenceScopes)[number];

export const isOccurrenceScope = (value: unknown): value is OccurrenceScope => occurrenceScopes.some((scope) => scope === value);

export const occurrencePath = (slug: string, id: string, day: string) => `/api/entities/${slug}/${id}/days/${day}`;

export const occurrenceDeletePath = (slug: string, id: string, day: string, scope: OccurrenceScope, timeZone: string) => `${occurrencePath(slug, id, day)}?${new URLSearchParams({ scope, timeZone })}`;

export interface OccurrenceChange {
  scope: OccurrenceScope;
  values: EntityValues;
  timeZone: string;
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
}

export type OccurrenceWrite = { kind: "part"; values: EntityValues } | { kind: "cut"; series: EntityValues; from: string; next: EntityValues | null } | { kind: "delete" };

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

const ruleOf = (reminder: Reminder) => JSON.stringify([reminder.repeat, reminder.days, reminder.anchor, reminder.until ?? null, reminder.every ?? 1]);

function storedOf(type: EntityType, values: Values): EntityValues {
  const computed = new Set(type.fields.filter((field) => !isStoredField(field)).map((field) => field.key));
  return Object.fromEntries(Object.entries(values).filter(([key]) => !computed.has(key)));
}

function withoutSeries({ keys }: SeriesShape, values: EntityValues): EntityValues {
  const { [keys.link]: _link, [keys.day]: _day, [keys.skipped]: _skipped, ...rest } = values;
  return rest;
}

function timesOf({ start, end }: SeriesShape, base: Values, moved: Reminder, edits: EntityValues): EntityValues {
  if (!end) return { [start.key]: moved };
  const was = readReminder(base[start.key]);
  const ended = base[end.key];
  const length = was && typeof ended === "string" ? Date.parse(ended) - Date.parse(was.at) : 0;
  const sent = edits[end.key];
  return { [start.key]: moved, [end.key]: sent !== undefined ? sent : new Date(Date.parse(moved.at) + length).toISOString() };
}

function occurrenceValues(shape: SeriesShape, values: Values, rule: Reminder, day: string, timeZone: string): EntityValues {
  return { ...values, ...timesOf(shape, values, reminderOn(rule, day, timeZone), {}) };
}

const once = (reminder: Reminder) => reminderOf(reminder, "never");

export function occurrenceWrite(type: EntityType, { series, part, day, today, timeZone }: Occurrence, scope: OccurrenceScope, given: EntityValues | null): OccurrenceWrite | OccurrenceRefusal {
  const shape = seriesShapeOf(type);
  const { keys, start } = shape;
  const rule = readReminder(series.values[start.key]);
  if (!rule || !isOccurrence(rule, day, timeZone)) return refused(400, words.notOccurrenceError);
  const edits = given && withoutSeries(shape, given);
  const sent = edits && Object.hasOwn(edits, start.key) ? readReminder(edits[start.key]) : null;
  const sameRule = sent === null || ruleOf(sent) === ruleOf(rule);
  const occurrence = occurrenceValues(shape, storedOf(type, series.values), rule, day, timeZone);
  if (scope === "day") {
    if (!sameRule && sent?.repeat !== "never") return refused(400, words.repeatError);
    const base = part ? storedOf(type, part.values) : occurrence;
    const moved = once(sent ?? (readReminder(base[start.key]) as Reminder));
    return { kind: "part", values: { ...base, ...edits, ...timesOf(shape, base, moved, edits ?? {}), [keys.link]: series.id, [keys.day]: day, [keys.skipped]: edits === null } };
  }
  if (day < today) return refused(409, words.pastError);
  const first = reminderDay(rule, timeZone) === day;
  const ended = { [start.key]: reminderOf(rule, rule.repeat, { ...rule, until: daysAfter(day, -1) }) };
  if (edits === null) return first ? { kind: "delete" } : { kind: "cut", series: ended, from: day, next: null };
  const moved = sent === null ? (occurrence[start.key] as Reminder) : sameRule ? { ...reminderOn(rule, reminderDay(sent, timeZone), timeZone), at: sent.at, timed: sent.timed } : sent;
  const times = timesOf(shape, occurrence, moved, edits);
  if (first) return { kind: "cut", series: { ...edits, ...times }, from: day, next: null };
  return { kind: "cut", series: ended, from: day, next: { ...occurrence, ...edits, ...times, [keys.link]: null, [keys.day]: null, [keys.skipped]: false } };
}

export const isOccurrenceRefusal = (write: OccurrenceWrite | OccurrenceRefusal): write is OccurrenceRefusal => "status" in write;
