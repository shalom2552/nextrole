import type { DeclaredFieldKind, FieldDefinition, FieldOfKind, LabeledValue } from "../entity-types.js";
import { isUuid } from "../ids.js";
import { fail, ok, type ParseResult } from "../parse.js";
import { parseRichText } from "../rich-text/rich-text.js";

export const fieldTextLimits = { text: 500, longText: 20000, url: 2000, email: 254, phone: 40, labeledValue: 500 } as const;

function isBlank(input: unknown): boolean {
  return input === undefined || input === null || (typeof input === "string" && input.trim() === "");
}

export function parseString(label: string, input: unknown, max: number): ParseResult<string | null> {
  if (isBlank(input)) return ok(null);
  if (typeof input !== "string") return fail(`${label} must be text.`);
  const value = input.trim();
  if (value.length > max) return fail(`${label} can be at most ${max} characters.`);
  return ok(value);
}

function parseChecked(
  field: FieldDefinition,
  input: unknown,
  max: number,
  check: (value: string) => string | null,
  message: string,
): ParseResult<string | null> {
  const parsed = parseString(field.label, input, max);
  if (!parsed.ok || parsed.value === null) return parsed;
  const value = check(parsed.value);
  return value === null ? fail(`${field.label} ${message}`) : ok(value);
}

const schemePattern = /^[a-z][a-z\d+.-]*:/i;

// A missing scheme reads as https; only http and https addresses with a dotted host and no login are kept.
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
const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function calendarDate(value: string): string | null {
  const match = datePattern.exec(value);
  if (!match) return null;
  const [, year, month, day] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? value : null;
}

function instant(value: string): string | null {
  const time = Date.parse(value);
  return dateTimePattern.test(value) && !Number.isNaN(time) ? new Date(time).toISOString() : null;
}

type Parser<K extends DeclaredFieldKind> = (field: FieldOfKind<K>, input: unknown) => ParseResult<unknown>;

// Each kind reads its wire value into the value the api stores; a missing value reads as the kind's empty value.
const parserByKind: { [K in DeclaredFieldKind]: Parser<K> } = {
  text: (field, input) => parseString(field.label, input, fieldTextLimits.text),
  longText: (field, input) => parseString(field.label, input, fieldTextLimits.longText),
  richText: (field, input) => parseRichText(field.label, input ?? null),
  number: (field, input) => {
    if (input === undefined || input === null) return ok(null);
    if (typeof input !== "number" || !Number.isFinite(input)) return fail(`${field.label} must be a number.`);
    const { min, max } = field;
    const below = min !== undefined && input < min;
    const above = max !== undefined && input > max;
    if (!below && !above) return ok(input);
    if (min !== undefined && max !== undefined) return fail(`${field.label} must be between ${min} and ${max}.`);
    return below ? fail(`${field.label} must be at least ${min}.`) : fail(`${field.label} must be at most ${max}.`);
  },
  date: (field, input) =>
    field.time
      ? parseChecked(field, input, fieldTextLimits.text, instant, "must be a date and time.")
      : parseChecked(field, input, fieldTextLimits.text, calendarDate, "must be a date."),
  checkbox: (field, input) => {
    if (input === undefined || input === null) return ok(false);
    return typeof input === "boolean" ? ok(input) : fail(`${field.label} must be checked or not.`);
  },
  url: (field, input) =>
    parseChecked(field, input, fieldTextLimits.url, webAddress, "must be a web address like https://example.com."),
  email: (field, input) =>
    parseChecked(field, input, fieldTextLimits.email, (value) => (emailPattern.test(value) ? value : null), "must be an email address."),
  phone: (field, input) =>
    parseChecked(
      field,
      input,
      fieldTextLimits.phone,
      (value) => (phonePattern.test(value) && /\d.*\d.*\d/.test(value) ? value : null),
      "must be a phone number.",
    ),
  singleOption: (field, input) => {
    if (isBlank(input)) return ok(null);
    return isUuid(input) ? ok(input) : fail(`${field.label} must be one of its options.`);
  },
  multiOption: (field, input) => {
    if (input === undefined || input === null) return ok([]);
    if (!Array.isArray(input)) return fail(`${field.label} must be a list of options.`);
    if (!input.every(isUuid)) return fail(`${field.label} must be one of its options.`);
    if (new Set(input).size !== input.length) return fail(`${field.label} has the same option twice.`);
    return ok(input);
  },
  relation: (field, input) => {
    if (!field.several) {
      if (isBlank(input)) return ok(null);
      return isUuid(input) ? ok(input) : fail(`${field.label} must be a record.`);
    }
    if (input === undefined || input === null) return ok([]);
    if (!Array.isArray(input) || !input.every(isUuid)) return fail(`${field.label} must be a list of records.`);
    if (new Set(input).size !== input.length) return fail(`${field.label} has the same record twice.`);
    return ok(input);
  },
  labeledValues: (field, input) => {
    if (input === undefined || input === null) return ok([]);
    if (!Array.isArray(input)) return fail(`${field.label} must be a list.`);
    const rows: LabeledValue[] = [];
    const ids = new Set<string>();
    for (const row of input as unknown[]) {
      if (typeof row !== "object" || row === null || Array.isArray(row)) return fail(`${field.label} must be a list of rows.`);
      const { id, option, value } = row as Record<string, unknown>;
      if (!isUuid(option)) return fail(`${field.label} needs an option on every row.`);
      if (typeof value !== "string" || value.trim() === "") return fail(`${field.label} needs a value on every row.`);
      const text = value.trim();
      if (text.length > fieldTextLimits.labeledValue) {
        return fail(`${field.label} can be at most ${fieldTextLimits.labeledValue} characters.`);
      }
      if (id === undefined) {
        rows.push({ option, value: text });
        continue;
      }
      if (!isUuid(id)) return fail(`${field.label} has an invalid row id.`);
      if (ids.has(id)) return fail(`${field.label} has the same row twice.`);
      ids.add(id);
      rows.push({ id, option, value: text });
    }
    return ok(rows);
  },
};

// A rich-text field reads into `RichText` (document and derived text); every other kind into its wire value.
export function parseFieldValue(field: FieldDefinition, input: unknown): ParseResult<unknown> {
  return (parserByKind[field.kind] as Parser<DeclaredFieldKind>)(field as never, input);
}

// What a field holds when nothing is entered: null, false for a checkbox, no options for a multi option, no records for a multi relation, no rows for labeled values.
export function emptyFieldValue(field: FieldDefinition): unknown {
  const parsed = parseFieldValue(field, undefined);
  return parsed.ok ? parsed.value : null;
}
