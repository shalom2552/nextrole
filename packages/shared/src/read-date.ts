import { copy, formatLocal, formatTime } from "./copy/index.js";
import { dayNumber } from "./days.js";
import { localDay } from "./lists/filters.js";

export interface NearDays {
  today: string;
  yesterday: string;
  tomorrow: string;
}

export function localDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date);
}

export function readDate(
  at: string,
  today: string,
  { near = copy.common.when, time = false, weekday = true, dated = false }: { near?: NearDays; time?: boolean; weekday?: boolean; dated?: boolean } = {},
): string {
  const day = localDay(at);
  if (day === null) return "";
  const ago = dayNumber(today) - dayNumber(day);
  const words = ago === 0 ? near.today : ago === 1 ? near.yesterday : ago === -1 ? near.tomorrow : null;
  const thisWeek = weekday && !dated && ago < -1 && ago > -7;
  const shortDay: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", ...(dated && { weekday: "short" }), ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) };
  const date = words ?? formatLocal(localDate(day), thisWeek ? { weekday: "long" } : shortDay);
  return time ? `${date}, ${formatTime(at)}` : date;
}
