import type { DeclaredFieldKind, FieldDefinition, FieldOfKind } from "../entity-types.js";
import { copy } from "../copy/index.js";
import { calendarDate, isCalendarDay } from "../days.js";
import { fixedListOf, fixedValueOf, repeats } from "../fixed-lists.js";
import { isUuid } from "../ids.js";
import { cleanText, fail, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import { parseRichText } from "../rich-text/rich-text.js";
import type { DayTime } from "./day-time.js";
import type { FollowUp } from "./follow-up.js";
import { endsInTime, everyMax, isEvery, isMonthDay, isRepeat, isWeekday, type Reminder, reminderOf } from "./reminder.js";
import { isRecordLink, readRecordLinks } from "./record-links.js";
import { parseSalary } from "./salary.js";

export { datePattern, isCalendarDay } from "../days.js";

export const emptyValues: readonly unknown[] = [null, "", false, []];

export function isEmptyValue(value: unknown): boolean {
  return value === undefined || emptyValues.some((empty) => (Array.isArray(empty) ? Array.isArray(value) && value.length === 0 : value === empty));
}

const idOf = (held: unknown) => (isRecord(held) ? held.id : held);

export const idsOf = (value: unknown): string[] => (isEmptyValue(value) ? [] : Array.isArray(value) ? value : [value]).map(idOf).filter((id) => typeof id === "string");

export const fieldTextLimits = { text: 500, longText: 20000, richText: 50000, url: 2000, email: 254, phone: 40 } as const;

function isBlank(input: unknown): boolean {
  return input === undefined || input === null || (typeof input === "string" && cleanText(input) === "");
}

export function parseString(label: string, input: unknown, max: number): ParseResult<string | null> {
  if (isBlank(input)) return ok(null);
  if (typeof input !== "string") return fail(copy.fields.value.mustBeText(label));
  const value = cleanText(input);
  if (value.length > max) return fail(tooLong(label, max));
  return ok(value);
}

function parseChecked(field: FieldDefinition, input: unknown, max: number, check: (value: string) => string | null, message: (label: string) => string): ParseResult<string | null> {
  const parsed = parseString(field.label, input, max);
  if (!parsed.ok || parsed.value === null) return parsed;
  const value = check(parsed.value);
  return value === null ? fail(message(field.label)) : ok(value);
}

const schemePattern = /^[a-z][a-z\d+.-]*:/i;

export function webAddress(value: string): string | null {
  const withScheme = schemePattern.test(value) ? value : `https://${value}`;
  if (!URL.canParse(withScheme)) return null;
  const url = new URL(withScheme);
  const web = (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".");
  if (url.username || url.password) return null;
  return web ? withScheme : null;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[\d\s().-]+$/;
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function instant(value: string): string | null {
  const time = Date.parse(value);
  return dateTimePattern.test(value) && !Number.isNaN(time) ? new Date(time).toISOString() : null;
}

const followUpKeys = new Set(["at", "timed", "note"]);
const reminderKeys = new Set(["at", "timed", "repeat", "days", "anchor", "until", "every"]);

const hasOnly = (input: Record<string, unknown>, keys: ReadonlySet<string>) => Object.keys(input).every((key) => keys.has(key));

function parseWhen(label: string, input: Record<string, unknown>): ParseResult<DayTime | null> {
  const timed = input.timed ?? false;
  if (typeof timed !== "boolean") return fail(copy.fields.dayTime.timedOnOff(label));
  if (input.at === undefined || input.at === null) return timed ? fail(copy.fields.dayTime.timeNeedsDate(label)) : ok(null);
  const at = typeof input.at === "string" ? instant(input.at) : null;
  return at === null ? fail(copy.fields.value.dateTime(label)) : ok({ at, timed });
}

function parseDays(label: string, input: unknown): ParseResult<readonly number[]> {
  const days = input ?? [];
  if (!Array.isArray(days) || !days.every(isWeekday)) return fail(copy.fields.value.weekdayList(label));
  return new Set(days).size === days.length ? ok(days) : fail(copy.fields.value.weekdayTwice(label));
}

function parseReminder(label: string, input: unknown): ParseResult<Reminder | null> {
  const words = copy.fields.reminder;
  if (input === undefined || input === null) return ok(null);
  if (!isRecord(input) || !hasOnly(input, reminderKeys)) return fail(words.shape(label));
  const when = parseWhen(label, input);
  if (!when.ok) return when;
  const repeat = input.repeat ?? "never";
  if (!isRepeat(repeat))
    return fail(
      copy.fields.value.fixedChoice(
        words.repeatLabel(label),
        repeats.values.map((entry) => entry.label),
      ),
    );
  const days = parseDays(words.daysLabel(label), input.days);
  if (!days.ok) return days;
  const anchor = input.anchor ?? null;
  if (anchor !== null && !isMonthDay(anchor)) return fail(copy.fields.value.between(words.anchorLabel(label), 1, 31));
  const until = input.until ?? null;
  if (until !== null && !isCalendarDay(until)) return fail(copy.fields.value.date(words.untilLabel(label)));
  const every = input.every ?? 1;
  if (!isEvery(every)) return fail(copy.fields.value.between(words.everyLabel(label), 1, everyMax));
  if (when.value === null) return repeat === "never" && days.value.length === 0 && anchor === null && until === null && every === 1 ? ok(null) : fail(words.needsDate(label));
  if (until !== null && repeat === "never") return fail(words.untilNeedsRepeat(label));
  if (until !== null && !endsInTime(when.value, until)) return fail(words.untilBeforeDate(label));
  return ok(reminderOf(when.value, repeat, { days: days.value, anchor, until, every }));
}

function parseFollowUp(label: string, input: unknown): ParseResult<FollowUp | null> {
  if (input === undefined || input === null) return ok(null);
  if (!isRecord(input) || !hasOnly(input, followUpKeys)) return fail(copy.fields.followUp.shape(label));
  const note = parseString(copy.fields.followUp.noteLabel(label), input.note, fieldTextLimits.text);
  if (!note.ok) return note;
  if (note.value !== null && (input.at === undefined || input.at === null)) return fail(copy.fields.followUp.noteNeedsDate(label));
  const when = parseWhen(label, input);
  if (!when.ok) return when;
  return ok(when.value && { ...when.value, note: note.value });
}

type Parser<K extends DeclaredFieldKind> = (field: FieldOfKind<K>, input: unknown) => ParseResult<unknown>;

const parserByKind: { [K in DeclaredFieldKind]: Parser<K> } = {
  text: (field, input) => parseString(field.label, input, fieldTextLimits.text),
  longText: (field, input) => parseString(field.label, input, fieldTextLimits.longText),
  richText: (field, input) => {
    const parsed = parseRichText(field.label, input ?? null);
    return parsed.ok && parsed.value && parsed.value.text.length > fieldTextLimits.richText ? fail(tooLong(field.label, fieldTextLimits.richText)) : parsed;
  },
  number: (field, input) => {
    if (input === undefined || input === null) return ok(null);
    if (typeof input !== "number" || !Number.isFinite(input)) return fail(copy.fields.value.mustBeNumber(field.label));
    if (field.whole && !Number.isInteger(input)) return fail(copy.fields.value.wholeNumber(field.label));
    const { min, max } = field;
    const below = min !== undefined && input < min;
    const above = max !== undefined && input > max;
    if (!below && !above) return ok(input);
    if (min !== undefined && max !== undefined) return fail(copy.fields.value.between(field.label, min, max));
    return below ? fail(copy.fields.value.atLeast(field.label, min)) : fail(copy.fields.value.atMost(field.label, max));
  },
  date: (field, input) =>
    field.time ? parseChecked(field, input, fieldTextLimits.text, instant, copy.fields.value.dateTime) : parseChecked(field, input, fieldTextLimits.text, calendarDate, copy.fields.value.date),
  checkbox: (field, input) => {
    if (input === undefined || input === null) return ok(false);
    return typeof input === "boolean" ? ok(input) : fail(copy.fields.value.checked(field.label));
  },
  url: (field, input) => parseChecked(field, input, fieldTextLimits.url, webAddress, copy.fields.value.url),
  email: (field, input) => parseChecked(field, input, fieldTextLimits.email, (value) => (emailPattern.test(value) ? value : null), copy.fields.value.email),
  phone: (field, input) => parseChecked(field, input, fieldTextLimits.phone, (value) => (phonePattern.test(value) && /\d.*\d.*\d/.test(value) ? value : null), copy.fields.value.phone),
  singleOption: (field, input) => {
    if (isBlank(input)) return ok(null);
    return isUuid(input) ? ok(input) : fail(copy.fields.value.oneOption(field.label));
  },
  multiOption: (field, input) => {
    if (input === undefined || input === null) return ok([]);
    if (!Array.isArray(input)) return fail(copy.fields.value.optionList(field.label));
    if (!input.every(isUuid)) return fail(copy.fields.value.oneOption(field.label));
    if (new Set(input).size !== input.length) return fail(copy.fields.value.optionTwice(field.label));
    return ok(input);
  },
  relation: (field, input) => {
    if (!field.several) {
      if (isBlank(input)) return ok(null);
      return isUuid(input) ? ok(input) : fail(copy.fields.value.oneRecord(field.label));
    }
    if (input === undefined || input === null) return ok([]);
    if (!Array.isArray(input) || !input.every(isUuid)) return fail(copy.fields.value.recordList(field.label));
    if (new Set(input).size !== input.length) return fail(copy.fields.value.recordTwice(field.label));
    return ok(input);
  },
  recordLinks: (field, input) => {
    if (input === undefined || input === null) return ok([]);
    if (!Array.isArray(input) || !input.every(isRecordLink)) return fail(copy.fields.value.recordList(field.label));
    const links = readRecordLinks(input);
    if (new Set(links.map((link) => link.id)).size !== links.length) return fail(copy.fields.value.recordTwice(field.label));
    return ok(links);
  },
  salary: (field, input) => parseSalary(field.label, input),
  followUp: (field, input) => parseFollowUp(field.label, input),
  reminder: (field, input) => parseReminder(field.label, input),
  fixedOption: (field, input) => {
    if (isBlank(input)) return ok(null);
    const list = fixedListOf(field.fixedList);
    const known = fixedValueOf(list, input);
    return known
      ? ok(known.value)
      : fail(
          copy.fields.value.fixedChoice(
            field.label,
            list.values.map((entry) => entry.label),
          ),
        );
  },
};

export function parseFieldValue(field: FieldDefinition, input: unknown): ParseResult<unknown> {
  return (parserByKind[field.kind] as Parser<DeclaredFieldKind>)(field as never, input);
}

export function emptyFieldValue(field: FieldDefinition): unknown {
  const parsed = parseFieldValue(field, undefined);
  return parsed.ok ? parsed.value : null;
}

export function hasStartingValue(field: FieldDefinition): boolean {
  return (field.kind === "fixedOption" && field.required === true) || (field.kind === "date" && field.initial === "now");
}

export function startingValue(field: FieldDefinition, now: Date): unknown {
  if (!hasStartingValue(field)) return undefined;
  if (field.kind === "fixedOption") return fixedListOf(field.fixedList).values[0]?.value;
  return field.kind === "date" && !field.time ? now.toISOString().slice(0, 10) : now.toISOString();
}
