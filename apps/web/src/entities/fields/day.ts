import { copy, dayMs, formatDays } from "@nextrole/shared";

export { formatTime } from "@nextrole/shared";

function localDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date);
}

export function formatDay(day: string): string {
  return localDate(day).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatInstant(at: string): string {
  return new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const wallClock = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds());
const calendarDay = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());

const unitFormat = (unit: "hour" | "minute", count: number) => new Intl.NumberFormat(undefined, { style: "unit", unit, unitDisplay: "long" }).format(count);

export function formatDuration(from: Date, to: Date): string {
  if (wallClock(to) - wallClock(from) >= dayMs) return formatDays(Math.round((calendarDay(to) - calendarDay(from)) / dayMs));
  const ms = to.getTime() - from.getTime();
  if (ms >= 3_600_000) return unitFormat("hour", Math.floor(ms / 3_600_000));
  if (ms >= 60_000) return unitFormat("minute", Math.floor(ms / 60_000));
  return copy.records.fields.underAMinute;
}
