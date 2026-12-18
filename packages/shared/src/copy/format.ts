import { dayMs } from "../clock.js";
import type { Forms } from "./terms.js";

const plurals = new Intl.PluralRules("en-US");

export const quote = (text: string) => `“${text}”`;

export const plural = (n: number, forms: Forms) => (plurals.select(n) === "one" ? forms.one : forms.many);

export const count = (n: number, forms: Forms) => `${n.toLocaleString("en-US")} ${plural(n, forms)}`;

const ordinals = new Intl.PluralRules("en-US", { type: "ordinal" });

const ordinalEnds: Record<Intl.LDMLPluralRule, string> = { zero: "th", one: "st", two: "nd", few: "rd", many: "th", other: "th" };

export const ordinal = (n: number) => `${n}${ordinalEnds[ordinals.select(n)]}`;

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

const formats = new Map<string, Intl.DateTimeFormat>();

function dateFormat(options: Intl.DateTimeFormatOptions, offset = ""): Intl.DateTimeFormat {
  const key = `${offset} ${JSON.stringify(options)}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, options);
    formats.set(key, format);
  }
  return format;
}

export const formatLocal = (date: Date, options: Intl.DateTimeFormatOptions) => dateFormat(options, String(date.getTimezoneOffset())).format(date);

export const formatTime = (at: string) => formatLocal(new Date(at), { timeStyle: "short" });

const dayNoon = (day: string) => new Date(`${day}T12:00:00.000Z`);

export const formatClock = (at: string, timeZone: string) => dateFormat({ timeStyle: "short", timeZone }).format(new Date(at));

const dayIn = (at: string, timeZone: string) => dateFormat({ year: "numeric", month: "numeric", day: "numeric", timeZone }).format(new Date(at));

function rangeGap(): string {
  const parts = dateFormat({ timeStyle: "short", timeZone: "UTC" }).formatRangeToParts(Date.UTC(2023, 0, 2, 9), Date.UTC(2023, 0, 2, 10));
  return parts.find((part, index) => part.source === "shared" && parts[index - 1]?.source === "startRange")?.value ?? "";
}

export function formatClockRange(start: string, end: string, timeZone: string): string {
  if (dayIn(start, timeZone) !== dayIn(end, timeZone)) return `${formatClock(start, timeZone)}${rangeGap()}${formatClock(end, timeZone)}`;
  return dateFormat({ timeStyle: "short", timeZone }).formatRange(new Date(start), new Date(end));
}

const twelveHour = () => dateFormat({ hour: "numeric", timeZone: "UTC" }).resolvedOptions().hour12 === true;

const onTheHour = (at: string, timeZone: string) => dateFormat({ minute: "numeric", timeZone }).format(new Date(at)) === "0";

export const formatShortClock = (at: string, timeZone: string) =>
  twelveHour() && onTheHour(at, timeZone) ? dateFormat({ hour: "numeric", timeZone }).format(new Date(at)) : formatClock(at, timeZone);

export function formatShortClockRange(start: string, end: string, timeZone: string): string {
  const hourly = twelveHour() && onTheHour(start, timeZone) && onTheHour(end, timeZone) && dayIn(start, timeZone) === dayIn(end, timeZone);
  return hourly ? dateFormat({ hour: "numeric", timeZone }).formatRange(new Date(start), new Date(end)) : formatClockRange(start, end, timeZone);
}

export const formatDay = (day: string, options: Omit<Intl.DateTimeFormatOptions, "timeZone">) => dateFormat({ ...options, timeZone: "UTC" }).format(dayNoon(day));

export const formatLongDay = (day: string) => formatDay(day, { weekday: "long", month: "long", day: "numeric" });

export function formatDayRange(from: string, to: string, year: boolean) {
  const parts = dateFormat({ month: "short", day: "numeric", ...(year && { year: "numeric" }), timeZone: "UTC" }).formatRangeToParts(dayNoon(from), dayNoon(to));
  const shown = year ? parts : parts.filter((part, at) => part.type !== "year" && !(part.type === "literal" && parts[at + 1]?.type === "year"));
  return shown.map((part) => part.value).join("");
}

export function formatHour(hour: number): string {
  return dateFormat(twelveHour() ? { hour: "numeric", timeZone: "UTC" } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1, hour)));
}

const firstSunday = Date.UTC(2023, 0, 1);

export const formatWeekdayOf = (weekday: number, width: "long" | "short" | "narrow") => formatLocal(new Date(firstSunday + weekday * dayMs), { weekday: width, timeZone: "UTC" });

export const formatDayDate = (at: string) => formatLocal(new Date(at), { weekday: "short", month: "short", day: "numeric" });

export const dayForms: Forms = { one: "day", many: "days" };

export const formatDays = (days: number, length: "long" | "short" = "long") => (length === "short" ? `${days}d` : count(days, dayForms));

export const formatOverdue = (days: number) => `${formatDays(days)} overdue`;
