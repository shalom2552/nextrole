import type { FieldDefinition } from "../entity-types.js";
import { datePattern, parseFieldValue } from "../fields/values.js";
import { isUuid } from "../ids.js";
import { isRecord } from "../parse.js";
import { holdsOnly, isKey, isOneOf } from "./read.js";

export const numberFilterOps = ["lt", "gt", "eq", "between"] as const;

export type NumberFilterOp = (typeof numberFilterOps)[number];

export const dateFilterOps = ["before", "after", "between"] as const;

export type DateFilterOp = (typeof dateFilterOps)[number];

// A range with one end open is at least `from`, or at most `to`; with neither it would keep everything, so it is no filter.
export type FilterRange<T> = { from: T; to: T | null } | { from: null; to: T };

// Only complete filters: an editor keeps a half-typed value to itself until it reads as one of these.
export type ListFilter =
  | { field: string; type: "number"; op: Exclude<NumberFilterOp, "between">; value: number }
  | ({ field: string; type: "number"; op: "between" } & FilterRange<number>)
  | { field: string; type: "date"; op: Exclude<DateFilterOp, "between">; date: string }
  | ({ field: string; type: "date"; op: "between" } & FilterRange<string>)
  | { field: string; type: "options"; ids: readonly string[] }
  | { field: string; type: "checkbox"; checked: boolean };

export type FilterType = ListFilter["type"];

export type FilterOf<T extends FilterType> = Extract<ListFilter, { type: T }>;

interface FilterKind<T extends FilterType> {
  // Every key the filter holds must be there and nothing else, so a saved filter never carries a stray value.
  read: (input: Record<string, unknown>, field: string) => FilterOf<T> | null;
  matches: (filter: FilterOf<T>, value: unknown) => boolean;
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

// Read as a date field reads its value, so a filter day is a real calendar day exactly when a stored one is.
const dayField: FieldDefinition = { key: "date", label: "Date", kind: "date" };

const isDay = (value: unknown): value is string => {
  const read = typeof value === "string" ? parseFieldValue(dayField, value) : null;
  return read?.ok === true && read.value === value;
};

function readRange<T>(input: Record<string, unknown>, isEnd: (value: unknown) => value is T): FilterRange<T> | null {
  const { from, to } = input;
  const end = (value: unknown) => value === null || isEnd(value);
  if (!end(from) || !end(to)) return null;
  if (from !== null) return { from: from as T, to: to as T | null };
  return to === null ? null : { from: null, to: to as T };
}

// Ends given in reverse are read in order; both ends count.
function within<T extends number | string>(value: T, { from, to }: FilterRange<T>): boolean {
  if (from === null) return to !== null && value <= to;
  if (to === null) return from <= value;
  const [low, high] = from <= to ? [from, to] : [to, from];
  return low <= value && value <= high;
}

const pad = (part: number, width = 2) => String(part).padStart(width, "0");

// A date-only value is already a day; an instant falls on the day it is where the list is read.
function localDay(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (datePattern.test(value)) return value;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  const date = new Date(time);
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const filterKinds: { [T in FilterType]: FilterKind<T> } = {
  number: {
    read: (input, field) => {
      const { op } = input;
      if (!isOneOf(numberFilterOps, op)) return null;
      if (op !== "between") return holdsOnly(input, ["field", "type", "op", "value"]) && isNumber(input.value) ? { field, type: "number", op, value: input.value } : null;
      const range = holdsOnly(input, ["field", "type", "op", "from", "to"]) ? readRange(input, isNumber) : null;
      return range && { field, type: "number", op, ...range };
    },
    matches: (filter, value) => {
      if (!isNumber(value)) return false;
      switch (filter.op) {
        case "lt":
          return value < filter.value;
        case "gt":
          return value > filter.value;
        // Exact: a typed decimal reads to the same number in the record and in the filter.
        case "eq":
          return value === filter.value;
        case "between":
          return within(value, filter);
      }
    },
  },
  date: {
    read: (input, field) => {
      const { op } = input;
      if (!isOneOf(dateFilterOps, op)) return null;
      if (op !== "between") return holdsOnly(input, ["field", "type", "op", "date"]) && isDay(input.date) ? { field, type: "date", op, date: input.date } : null;
      const range = holdsOnly(input, ["field", "type", "op", "from", "to"]) ? readRange(input, isDay) : null;
      return range && { field, type: "date", op, ...range };
    },
    matches: (filter, value) => {
      const day = localDay(value);
      if (day === null) return false;
      switch (filter.op) {
        case "before":
          return day < filter.date;
        case "after":
          return day > filter.date;
        case "between":
          return within(day, filter);
      }
    },
  },
  options: {
    read: (input, field) => {
      const { ids } = input;
      const valid = Array.isArray(ids) && ids.length > 0 && ids.every(isUuid) && new Set(ids).size === ids.length;
      return holdsOnly(input, ["field", "type", "ids"]) && valid ? { field, type: "options", ids } : null;
    },
    // A single option is one id and a multi option a list; either matches when it holds any of the filter's ids.
    matches: (filter, value) => {
      const held: unknown[] = Array.isArray(value) ? value : [value];
      return held.some((id) => typeof id === "string" && filter.ids.includes(id));
    },
  },
  checkbox: {
    read: (input, field) =>
      holdsOnly(input, ["field", "type", "checked"]) && typeof input.checked === "boolean" ? { field, type: "checkbox", checked: input.checked } : null,
    // An unchecked box is the empty value, so "not checked" is the one filter an empty value matches.
    matches: (filter, value) => (value === true) === filter.checked,
  },
};

// Indexed through a generic, so a type's reader and matcher are known to take that type's filter.
const kindOf = <T extends FilterType>(type: T): FilterKind<T> => filterKinds[type];

export function readFilter(input: unknown): ListFilter | null {
  if (!isRecord(input) || !isKey(input.field) || typeof input.type !== "string" || !Object.hasOwn(filterKinds, input.type)) return null;
  return kindOf(input.type as FilterType).read(input, input.field);
}

export function matchesFilter(filter: ListFilter, value: unknown): boolean {
  return kindOf(filter.type).matches(filter, value);
}
