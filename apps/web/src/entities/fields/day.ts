import { copy } from "@nextrole/shared";
export function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatShortDay(day: string, today: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const otherYear = day.slice(0, 4) !== today.slice(0, 4);
  return new Date(year, month - 1, date).toLocaleDateString(undefined, { month: "short", day: "numeric", ...(otherYear && { year: "numeric" }) });
}

export function formatInstantDay(at: string): string {
  return new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatTime(at: string): string {
  return new Date(at).toLocaleTimeString(undefined, { timeStyle: "short" });
}

export function formatInstant(at: string): string {
  return new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const dayMs = 86_400_000;
const wallClock = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds());
const calendarDay = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());

const unitFormat = (unit: "day" | "hour" | "minute", count: number, unitDisplay: "long" | "narrow" = "long") =>
  new Intl.NumberFormat(undefined, { style: "unit", unit, unitDisplay }).format(count);

export function calendarDaysSince(at: string, now: Date): number {
  return Math.max(0, Math.round((calendarDay(now) - calendarDay(new Date(at))) / dayMs));
}

export const formatDays = (days: number, display: "long" | "narrow") => unitFormat("day", days, display);

export function formatDuration(from: Date, to: Date): string {
  if (wallClock(to) - wallClock(from) >= dayMs) return unitFormat("day", Math.round((calendarDay(to) - calendarDay(from)) / dayMs));
  const ms = to.getTime() - from.getTime();
  if (ms >= 3_600_000) return unitFormat("hour", Math.floor(ms / 3_600_000));
  if (ms >= 60_000) return unitFormat("minute", Math.floor(ms / 60_000));
  return copy.records.fields.underAMinute;
}
