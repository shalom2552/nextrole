import { dayMs } from "../clock.js";
import type { Forms } from "./terms.js";

const plurals = new Intl.PluralRules("en-US");

export const quote = (text: string) => `“${text}”`;

export const plural = (n: number, forms: Forms) => (plurals.select(n) === "one" ? forms.one : forms.many);

export const count = (n: number, forms: Forms) => `${n} ${plural(n, forms)}`;

export function shortened(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const space = head.lastIndexOf(" ");
  return `${(space > max / 2 ? head.slice(0, space) : head).trimEnd()}…`;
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

export const formatTime = (at: string) => new Date(at).toLocaleTimeString(undefined, { timeStyle: "short" });

export const formatWeekday = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "long" });

const firstSunday = Date.UTC(2023, 0, 1);

export const formatWeekdayOf = (weekday: number, width: "long" | "short" | "narrow") =>
  new Date(firstSunday + weekday * dayMs).toLocaleDateString(undefined, { weekday: width, timeZone: "UTC" });

export const formatMonthDay = (at: string) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export const formatDayDate = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
