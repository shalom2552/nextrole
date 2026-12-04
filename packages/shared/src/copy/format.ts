import { dayMs } from "../clock.js";
import type { Forms } from "./terms.js";

const plurals = new Intl.PluralRules("en-US");

export const quote = (text: string) => `“${text}”`;

export const plural = (n: number, forms: Forms) => (plurals.select(n) === "one" ? forms.one : forms.many);

export const count = (n: number, forms: Forms) => `${n.toLocaleString("en-US")} ${plural(n, forms)}`;

export function shortened(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const space = head.search(/\s\S*$/);
  return `${(space > max / 2 ? head.slice(0, space) : head).replace(/[\s.,;:]+$/, "")}…`;
}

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

const firstSunday = Date.UTC(2023, 0, 1);

export const formatWeekdayOf = (weekday: number, width: "long" | "short" | "narrow") =>
  formatLocal(new Date(firstSunday + weekday * dayMs), { weekday: width, timeZone: "UTC" });

export const formatDayDate = (at: string) => formatLocal(new Date(at), { weekday: "short", month: "short", day: "numeric" });

export const dayForms: Forms = { one: "day", many: "days" };

export const formatDays = (days: number, length: "long" | "short" = "long") => (length === "short" ? `${days}d` : count(days, dayForms));
