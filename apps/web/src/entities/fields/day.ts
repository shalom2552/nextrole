import { copy } from "@nextrole/shared";
// A stored day is a calendar day, not an instant, so it is built in the local zone and reads as itself in every zone.
export function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date).toLocaleDateString(undefined, { dateStyle: "medium" });
}

// The local day of an instant, in the day's format, where the time of day is noise.
export function formatInstantDay(at: string): string {
  return new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatInstant(at: string): string {
  return new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const dayMs = 86_400_000;
// The clock on the wall, read as if it were UTC, so a day across a daylight saving change is still a day.
const wallClock = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds(), at.getMilliseconds());
const calendarDay = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());

const unitFormat = (unit: "day" | "hour" | "minute", count: number) => new Intl.NumberFormat(undefined, { style: "unit", unit, unitDisplay: "long" }).format(count);

// The largest whole unit, as a day count reads at a glance where "1 week, 2 days" would not. A day or more counts
// calendar days, as the dates shown beside it do.
export function formatDuration(from: Date, to: Date): string {
  if (wallClock(to) - wallClock(from) >= dayMs) return unitFormat("day", Math.round((calendarDay(to) - calendarDay(from)) / dayMs));
  const ms = to.getTime() - from.getTime();
  if (ms >= 3_600_000) return unitFormat("hour", Math.floor(ms / 3_600_000));
  if (ms >= 60_000) return unitFormat("minute", Math.floor(ms / 60_000));
  return copy.records.fields.underAMinute;
}
