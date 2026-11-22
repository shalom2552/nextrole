import { copy } from "@nextrole/shared";
export function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatInstantDay(at: string): string {
  return new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatInstant(at: string): string {
  return new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function formatInstantShort(at: string, thisYear: number): string {
  const when = new Date(at);
  if (when.getFullYear() !== thisYear) return when.toLocaleDateString(undefined, { dateStyle: "medium" });
  return when.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const dayMs = 86_400_000;
const wallClock = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds());
const calendarDay = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());

const unitFormat = (unit: "day" | "hour" | "minute", count: number) => new Intl.NumberFormat(undefined, { style: "unit", unit, unitDisplay: "long" }).format(count);

export function formatDuration(from: Date, to: Date): string {
  if (wallClock(to) - wallClock(from) >= dayMs) return unitFormat("day", Math.round((calendarDay(to) - calendarDay(from)) / dayMs));
  const ms = to.getTime() - from.getTime();
  if (ms >= 3_600_000) return unitFormat("hour", Math.floor(ms / 3_600_000));
  if (ms >= 60_000) return unitFormat("minute", Math.floor(ms / 60_000));
  return copy.records.fields.underAMinute;
}
