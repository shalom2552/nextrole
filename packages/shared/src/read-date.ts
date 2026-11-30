import { dayMs } from "./clock.js";
import { copy, formatTime } from "./copy/index.js";
import { localDay } from "./lists/filters.js";

export interface NearDays {
  today: string;
  yesterday: string;
  tomorrow: string;
}

const parts = (day: string) => day.split("-").map(Number) as [number, number, number];

const dayNumber = (day: string) => {
  const [year, month, date] = parts(day);
  return Date.UTC(year, month - 1, date) / dayMs;
};

const localDate = (day: string) => {
  const [year, month, date] = parts(day);
  return new Date(year, month - 1, date);
};

export function readDate(at: string, today: string, { near = copy.common.when, time = false }: { near?: NearDays; time?: boolean } = {}): string {
  const day = localDay(at) ?? today;
  const ago = dayNumber(today) - dayNumber(day);
  const words = ago === 0 ? near.today : ago === 1 ? near.yesterday : ago === -1 ? near.tomorrow : null;
  const date =
    words ??
    localDate(day).toLocaleDateString(
      undefined,
      ago > 1 && ago < 7 ? { weekday: "long" } : { month: "short", day: "numeric", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) },
    );
  return time ? `${date}, ${formatTime(at)}` : date;
}
