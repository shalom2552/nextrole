import { copy } from "../copy/index.js";
import { daysAfter, weekDays, weekdayOf } from "../days.js";
import { type BlockTimes, blockType, blockValues } from "../entities/blocks.js";
import { isRequiredField } from "../entity-types.js";
import { type EntityValues, parseFields } from "../fields/entity-values.js";
import { isWeekday, type Reminder, readReminder, reminderOf } from "../fields/reminder.js";
import { reminderDay } from "../fields/repeat.js";
import { failFields, type FieldsResult, isRecord } from "../parse.js";
import { type RichText, type RichTextDoc, sameRichText } from "../rich-text/rich-text.js";
import { clockMinutes, minuteMs, minutesInDay, wallClock, wallInstant, zonedWall } from "../zone.js";
import type { DatedItem } from "./dated.js";
import { dayNotes, holdsWhole, seriesShapeOf } from "./occurrences.js";

export interface RoutineValues {
  name: string;
  color: string | null;
  start: string;
  end: string;
  days: number[];
  remind: number | null;
  notes: RichTextDoc | null;
}

export interface RoutineBlock extends RoutineValues {
  id: string;
}

export type RoutineEdits = Partial<RoutineValues>;

export const routinePath = "/api/routine";

export const routineBlockPath = (id: string) => `${routinePath}/${id}`;

export const routineQuery = (timeZone: string) => `${routinePath}?${new URLSearchParams({ timeZone })}`;

export const routineDeletePath = (id: string, timeZone: string) => `${routineBlockPath(id)}?${new URLSearchParams({ timeZone })}`;

interface Stored {
  id: string;
  values: Readonly<Record<string, unknown>>;
}

type Timed = {
  start: Reminder;
  end: string;
};

type Written = Timed & {
  name: string;
  color: string | null;
  remind: number | null;
  notes?: RichTextDoc | null;
};

export type RoutineWrite =
  | { kind: "none" }
  | { kind: "refused"; message: string }
  | { kind: "update"; live: Written | Pick<Written, "remind"> }
  | { kind: "split"; ended: Omit<Written, "remind"> & { routine: true }; live: Written };

export type RoutineEnd = { kind: "delete" } | { kind: "end"; start: Reminder };

const words = copy.server.routine;
const labels = copy.records.blocks;
const clockPattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const plainFields = blockType.fields.filter((field) => ["name", "color", "remind", "notes"].includes(field.key));
const { keys, start: startField } = seriesShapeOf(blockType);
const routineKeys = ["name", "color", "start", "end", "days", "remind", "notes"] as const;

export type RoutineStatus = "live" | "ended";

export function routineStatus(values: Stored["values"]): RoutineStatus | null {
  if (values[keys.routine] !== true || values[keys.link] != null) return null;
  return readReminder(values[startField.key])?.until === undefined ? "live" : "ended";
}

export const isDetachedDay = (day: Pick<DatedItem, "id" | "series" | "occurrence">, record: Stored) =>
  day.occurrence !== undefined && record.id !== (day.series ?? day.id) && record.values[keys.link] == null;

export const hasRoutineOwn = (values: Stored["values"]) => holdsWhole(keys, values);

export const routineDayNotes = (day: Stored["values"], series: Stored["values"]) => (dayNotes(keys, day, series) as RichTextDoc | null | undefined) ?? null;

export const detachedPart = (day: Stored["values"], { remind, notes }: Pick<RoutineValues, "remind" | "notes">): EntityValues => ({
  [keys.link]: null,
  [keys.day]: null,
  [keys.skipped]: false,
  [keys.routine]: false,
  [keys.remind]: remind,
  [keys.notes]: routineDayNotes(day, { [keys.notes]: notes }),
  [keys.notesCleared]: false,
});

export function routinePartSync(was: Pick<RoutineValues, "name" | "color" | "start" | "end">, now: RoutineValues, day: string, timeZone: string): "detach" | EntityValues | null {
  if (!now.days.includes(weekdayOf(day))) return "detach";
  const timesChanged = was.start !== now.start || was.end !== now.end;
  const metaChanged = was.name !== now.name || was.color !== now.color;
  if (!timesChanged && !metaChanged) return null;
  return {
    ...(metaChanged && { name: now.name, color: now.color }),
    ...(timesChanged && blockValues(routineTimes(now, day, timeZone))),
  };
}

export const routineLength = ({ start, end }: Pick<RoutineValues, "start" | "end">) => (clockMinutes(end) - clockMinutes(start) + minutesInDay) % minutesInDay;

const daysOf = (days: readonly number[]) => [...new Set(days)].toSorted((a, b) => a - b);

export function routineTimes(values: Pick<RoutineValues, "start" | "end">, day: string, timeZone: string): BlockTimes {
  const start = wallInstant(day, clockMinutes(values.start), timeZone);
  return { start, end: new Date(Date.parse(start) + routineLength(values) * minuteMs).toISOString() };
}

export function routineStart(values: RoutineValues, today: string, timeZone: string): Timed {
  const offset = Array.from({ length: weekDays }, (_, by) => by).find((by) => values.days.includes(weekdayOf(daysAfter(today, by)))) ?? 0;
  const { start, end } = routineTimes(values, daysAfter(today, offset), timeZone);
  return { start: reminderOf({ at: start, timed: true }, "weekly", { days: values.days }), end };
}

function ruleOf(record: Stored): Reminder {
  const rule = readReminder(record.values.start);
  if (!rule) throw new Error(`routine block ${record.id} has no start`);
  return rule;
}

export function routineOf(record: Stored, timeZone: string): RoutineBlock {
  const rule = ruleOf(record);
  const { name, color, end, remind, notes } = record.values;
  const from = zonedWall(rule.at, timeZone).minutes;
  const length = Math.round((Date.parse(String(end)) - Date.parse(rule.at)) / minuteMs);
  return {
    id: record.id,
    name: typeof name === "string" ? name : "",
    color: typeof color === "string" ? color : null,
    start: wallClock(from),
    end: wallClock((((from + length) % minutesInDay) + minutesInDay) % minutesInDay),
    days: daysOf(rule.days),
    remind: typeof remind === "number" ? remind : null,
    notes: (notes as RichTextDoc | null | undefined) ?? null,
  };
}

const endedRule = (rule: Reminder, today: string) => reminderOf(rule, rule.repeat, { ...rule, until: daysAfter(today, -1) });

const hasPast = (record: Stored, today: string, timeZone: string) => reminderDay(ruleOf(record), timeZone) < today;

function sameRoutineValue(was: RoutineValues, sent: RoutineEdits, key: keyof RoutineValues): boolean {
  if (key === "notes") return sameRichText(sent.notes, was.notes);
  return JSON.stringify(sent[key]) === JSON.stringify(key === "days" ? daysOf(was.days) : was[key]);
}

export function routineEdits(was: RoutineValues, now: RoutineEdits): RoutineEdits | null {
  const sent: RoutineEdits = now.days ? { ...now, days: daysOf(now.days) } : now;
  const changed = routineKeys.filter((key) => sent[key] !== undefined && !sameRoutineValue(was, sent, key));
  return changed.length > 0 ? (Object.fromEntries(changed.map((key) => [key, sent[key]])) as RoutineEdits) : null;
}

export function routineWrite(live: Stored, edits: RoutineEdits, today: string, timeZone: string): RoutineWrite {
  const { id: _, ...current } = routineOf(live, timeZone);
  const changed = routineEdits(current, edits);
  const merged = { ...current, ...changed };
  if (merged.start === merged.end) return { kind: "refused", message: words.lengthError };
  if (!changed) return { kind: "none" };
  if (Object.keys(changed).every((key) => key === "remind")) return { kind: "update", live: { remind: merged.remind } };
  const next = { name: merged.name, color: merged.color, remind: merged.remind, ...(changed.notes !== undefined && { notes: changed.notes }), ...routineStart(merged, today, timeZone) };
  if (!hasPast(live, today, timeZone)) return { kind: "update", live: next };
  const ended = {
    name: current.name,
    color: current.color,
    ...(current.notes && { notes: current.notes }),
    start: endedRule(ruleOf(live), today),
    end: String(live.values.end),
    routine: true as const,
  };
  return { kind: "split", ended, live: next };
}

export function routineEnd(live: Stored, today: string, timeZone: string): RoutineEnd {
  return hasPast(live, today, timeZone) ? { kind: "end", start: endedRule(ruleOf(live), today) } : { kind: "delete" };
}

function parseRoutine(input: unknown, mode: "create" | "update"): FieldsResult<RoutineEdits> {
  if (!isRecord(input)) return { ok: false, message: copy.fields.errors.recordMustBeObject, errors: {} };
  const { start, end, days, ...rest } = input;
  const parsed = parseFields(plainFields, rest, mode, (field) => isRequiredField(blockType, field));
  const errors: Record<string, string> = { ...parsed.errors };
  const { notes, ...plain } = parsed.value as Pick<RoutineValues, "name" | "color" | "remind"> & { notes?: RichText | null };
  const value: RoutineEdits = { ...plain, ...(notes !== undefined && { notes: notes?.doc ?? null }) };
  for (const [key, sent, label] of [
    ["start", start, labels.start],
    ["end", end, labels.end],
  ] as const) {
    if (sent === undefined) {
      if (mode === "create") errors[key] = copy.fields.value.required(label);
    } else if (typeof sent !== "string" || !clockPattern.test(sent)) errors[key] = words.clockError(label);
    else value[key] = sent;
  }
  if (days === undefined) {
    if (mode === "create") errors.days = copy.fields.value.required(labels.days);
  } else if (!Array.isArray(days) || !days.every(isWeekday)) errors.days = words.daysError(labels.days);
  else if (days.length === 0) errors.days = words.noDaysError(labels.days);
  else value.days = daysOf(days);
  if (value.start !== undefined && value.start === value.end) errors.end ??= words.lengthError;
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value };
}

export const parseRoutinePatch = (input: unknown): FieldsResult<RoutineEdits> => parseRoutine(input, "update");

export const parseRoutineCreate = (input: unknown): FieldsResult<RoutineValues> => parseRoutine(input, "create") as FieldsResult<RoutineValues>;
