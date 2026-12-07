import { dayMs } from "../clock.js";
import type { Forms } from "./terms.js";

const plurals = new Intl.PluralRules("en-US");

export const quote = (text: string) => `“${text}”`;

export const plural = (n: number, forms: Forms) => (plurals.select(n) === "one" ? forms.one : forms.many);

export const count = (n: number, forms: Forms) => `${n.toLocaleString("en-US")} ${plural(n, forms)}`;

export const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const joiners = {
  and: new Intl.ListFormat("en-US", { type: "conjunction" }),
  or: new Intl.ListFormat("en-US", { type: "disjunction" }),
};

export const list = (items: readonly string[], joiner: "and" | "or") => joiners[joiner].format(items);

export const article = (word: string, { start = false } = {}) => {
  const an = /^[aeiou]/i.test(word);
  if (start) return an ? "An" : "A";
  return an ? "an" : "a";
};

const localFormats = new Map<string, Intl.DateTimeFormat>();

export function formatLocal(date: Date, options: Intl.DateTimeFormatOptions): string {
  const key = `${date.getTimezoneOffset()} ${JSON.stringify(options)}`;
  let format = localFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, options);
    localFormats.set(key, format);
  }
  return format.format(date);
}

export const formatTime = (at: string) => formatLocal(new Date(at), { timeStyle: "short" });

const zonedFormats = new Map<string, Intl.DateTimeFormat>();

function zonedFormat(options: Intl.DateTimeFormatOptions & { timeZone: string }): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let format = zonedFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, options);
    zonedFormats.set(key, format);
  }
  return format;
}

const dayNoon = (day: string) => new Date(`${day}T12:00:00.000Z`);

export const formatClock = (at: string, timeZone: string) => zonedFormat({ timeStyle: "short", timeZone }).format(new Date(at));

export const formatClockRange = (start: string, end: string, timeZone: string) => zonedFormat({ timeStyle: "short", timeZone }).formatRange(new Date(start), new Date(end));

export const formatDay = (day: string, options: Omit<Intl.DateTimeFormatOptions, "timeZone">) => zonedFormat({ ...options, timeZone: "UTC" }).format(dayNoon(day));

export const formatDayRange = (from: string, to: string, year: boolean) =>
  zonedFormat({ month: "short", day: "numeric", ...(year && { year: "numeric" }), timeZone: "UTC" }).formatRange(dayNoon(from), dayNoon(to));

export function formatHour(hour: number): string {
  const twelve = zonedFormat({ hour: "numeric", timeZone: "UTC" }).resolvedOptions().hour12 === true;
  return zonedFormat(twelve ? { hour: "numeric", timeZone: "UTC" } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1, hour)));
}

const firstSunday = Date.UTC(2023, 0, 1);

export const formatWeekdayOf = (weekday: number, width: "long" | "short" | "narrow") =>
  formatLocal(new Date(firstSunday + weekday * dayMs), { weekday: width, timeZone: "UTC" });

export const formatDayDate = (at: string) => formatLocal(new Date(at), { weekday: "short", month: "short", day: "numeric" });

export const dayForms: Forms = { one: "day", many: "days" };

export const formatDays = (days: number, length: "long" | "short" = "long") => (length === "short" ? `${days}d` : count(days, dayForms));

export const formatOverdue = (days: number) => `${formatDays(days)} overdue`;
