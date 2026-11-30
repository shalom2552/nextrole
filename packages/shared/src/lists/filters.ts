import { dayMs } from "../clock.js";
import type { FieldDefinition } from "../entity-types.js";
import { datePattern, idsOf, parseFieldValue } from "../fields/values.js";
import { isUuid } from "../ids.js";
import { isRecord } from "../parse.js";
import { holdsOnly, isKey, isOneOf } from "./read.js";
import { zonedDay } from "../zone.js";

export const numberFilterOps = ["lt", "gt", "eq", "between"] as const;

export type NumberFilterOp = (typeof numberFilterOps)[number];

export const dateFilterOps = ["on", "before", "after", "between"] as const;

export type DateFilterOp = (typeof dateFilterOps)[number];

export const relativeDaysMax = 9999;

export type FilterDay = string | { days: number };

type FilterRange<T> = { from: T; to: T | null } | { from: null; to: T };

export type ListFilter =
  | { field: string; type: "number"; op: Exclude<NumberFilterOp, "between">; value: number }
  | ({ field: string; type: "number"; op: "between" } & FilterRange<number>)
  | { field: string; type: "date"; op: Exclude<DateFilterOp, "between">; date: FilterDay }
  | ({ field: string; type: "date"; op: "between" } & FilterRange<FilterDay>)
  | { field: string; type: "options"; ids: readonly string[]; not?: true; empty?: true }
  | { field: string; type: "fixed"; values: readonly string[] }
  | { field: string; type: "checkbox"; checked: boolean };

export type FilterType = ListFilter["type"];

export type FilterOf<T extends FilterType> = Extract<ListFilter, { type: T }>;

interface FilterKind<T extends FilterType> {
  read: (input: Record<string, unknown>, field: string) => FilterOf<T> | null;
  matcher: (filter: FilterOf<T>, today: string, timeZone?: string) => (value: unknown) => boolean;
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

const dayField: FieldDefinition = { key: "date", label: "Date", kind: "date" };

const readNumber = (value: unknown) => (isNumber(value) ? value : undefined);

function readFilterDay(value: unknown): FilterDay | undefined {
  if (typeof value === "string") {
    const read = parseFieldValue(dayField, value);
    return read.ok && read.value === value ? value : undefined;
  }
  if (!isRecord(value) || !holdsOnly(value, ["days"])) return undefined;
  const { days } = value;
  return typeof days === "number" && Number.isInteger(days) && Math.abs(days) <= relativeDaysMax ? { days: days || 0 } : undefined;
}

function readRange<T>(input: Record<string, unknown>, read: (value: unknown) => T | undefined): FilterRange<T> | null {
  const from = input.from === null ? null : read(input.from);
  const to = input.to === null ? null : read(input.to);
  if (from === undefined || to === undefined) return null;
  if (from !== null) return { from, to };
  return to === null ? null : { from, to };
}

function within<T extends number | string>(value: T, from: T | null, to: T | null): boolean {
  if (from === null) return to !== null && value <= to;
  if (to === null) return from <= value;
  const [low, high] = from <= to ? [from, to] : [to, from];
  return low <= value && value <= high;
}

const pad = (part: number, width = 2) => String(part).padStart(width, "0");

const isoDay = (year: number, month: number, day: number) => `${pad(year, 4)}-${pad(month + 1)}-${pad(day)}`;

export const dayOf = (date: Date, timeZone?: string) =>
  timeZone === undefined ? isoDay(date.getFullYear(), date.getMonth(), date.getDate()) : zonedDay(date, timeZone);

export function localInstant(day: string, hours = 0, minutes = 0, seconds = 0, ms = 0): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const at = new Date(0);
  at.setFullYear(year, month - 1, date);
  at.setHours(hours, minutes, seconds, ms);
  return at;
}

export function resolveFilterDay(day: FilterDay, today: string): string {
  if (typeof day === "string") return day;
  const [year, month, date] = today.split("-").map(Number) as [number, number, number];
  const at = new Date(0);
  at.setUTCFullYear(year, month - 1, date + day.days);
  return isoDay(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
}

export function localDay(value: unknown, timeZone?: string): string | null {
  if (typeof value !== "string") return null;
  if (datePattern.test(value)) return value;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : dayOf(new Date(time), timeZone);
}

export const dayNumber = (day: string) => {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, date) / dayMs;
};

export function daysSince(at: string, today: string): number {
  const day = localDay(at);
  return day === null ? 0 : Math.max(0, dayNumber(today) - dayNumber(day));
}

function dayTest(filter: FilterOf<"date">, today: string): (day: string) => boolean {
  const resolve = (slot: FilterDay | null) => (slot === null ? null : resolveFilterDay(slot, today));
  if (filter.op === "between") {
    const from = resolve(filter.from);
    const to = resolve(filter.to);
    return (day) => within(day, from, to);
  }
  const date = resolveFilterDay(filter.date, today);
  switch (filter.op) {
    case "on":
      return (day) => day === date;
    case "before":
      return (day) => day < date;
    case "after":
      return (day) => day > date;
  }
}

const filterKinds: { [T in FilterType]: FilterKind<T> } = {
  number: {
    read: (input, field) => {
      const { op } = input;
      if (!isOneOf(numberFilterOps, op)) return null;
      if (op !== "between") return holdsOnly(input, ["field", "type", "op", "value"]) && isNumber(input.value) ? { field, type: "number", op, value: input.value } : null;
      const range = holdsOnly(input, ["field", "type", "op", "from", "to"]) ? readRange(input, readNumber) : null;
      return range && { field, type: "number", op, ...range };
    },
    matcher: (filter) => (value) => {
      if (!isNumber(value)) return false;
      switch (filter.op) {
        case "lt":
          return value < filter.value;
        case "gt":
          return value > filter.value;
        case "eq":
          return value === filter.value;
        case "between":
          return within(value, filter.from, filter.to);
      }
    },
  },
  date: {
    read: (input, field) => {
      const { op } = input;
      if (!isOneOf(dateFilterOps, op)) return null;
      if (op !== "between") {
        const date = holdsOnly(input, ["field", "type", "op", "date"]) ? readFilterDay(input.date) : undefined;
        return date === undefined ? null : { field, type: "date", op, date };
      }
      const range = holdsOnly(input, ["field", "type", "op", "from", "to"]) ? readRange(input, readFilterDay) : null;
      return range && { field, type: "date", op, ...range };
    },
    matcher: (filter, today, timeZone) => {
      const test = dayTest(filter, today);
      return (value) => {
        const day = localDay(value, timeZone);
        return day !== null && test(day);
      };
    },
  },
  options: {
    read: (input, field) => {
      const { ids, not, empty } = input;
      const flags = (["not", "empty"] as const).filter((flag) => Object.hasOwn(input, flag));
      const valid =
        Array.isArray(ids) &&
        (ids.length > 0 || empty === true) &&
        ids.every(isUuid) &&
        new Set(ids).size === ids.length &&
        flags.every((flag) => input[flag] === true);
      return holdsOnly(input, ["field", "type", "ids", ...flags]) && valid ? { field, type: "options", ids, ...(not === true && { not }), ...(empty === true && { empty }) } : null;
    },
    matcher: (filter) => {
      const chosen = new Set(filter.ids);
      return (value) => {
        const held = idsOf(value);
        const hit = held.some((id) => chosen.has(id)) || (filter.empty === true && held.length === 0);
        return hit !== (filter.not === true);
      };
    },
  },
  fixed: {
    read: (input, field) => {
      const { values } = input;
      const valid = Array.isArray(values) && values.length > 0 && values.every(isKey) && new Set(values).size === values.length;
      return holdsOnly(input, ["field", "type", "values"]) && valid ? { field, type: "fixed", values } : null;
    },
    matcher: (filter) => (value) => typeof value === "string" && filter.values.includes(value),
  },
  checkbox: {
    read: (input, field) =>
      holdsOnly(input, ["field", "type", "checked"]) && typeof input.checked === "boolean" ? { field, type: "checkbox", checked: input.checked } : null,
    matcher: (filter) => (value) => (value === true) === filter.checked,
  },
};

const kindOf = <T extends FilterType>(type: T): FilterKind<T> => filterKinds[type];

export function readFilter(input: unknown): ListFilter | null {
  if (!isRecord(input) || !isKey(input.field) || typeof input.type !== "string" || !Object.hasOwn(filterKinds, input.type)) return null;
  return kindOf(input.type as FilterType).read(input, input.field);
}

export function filterMatcher(filter: ListFilter, today: string, timeZone?: string): (value: unknown) => boolean {
  return kindOf(filter.type).matcher(filter, today, timeZone);
}
