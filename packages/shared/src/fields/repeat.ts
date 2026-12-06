import { localDateTime, zonedInstant } from "../zone.js";
import { isWeekday, type Reminder } from "./reminder.js";

const pad = (part: number) => String(part).padStart(2, "0");

const partsOf = (day: string) => day.split("-").map(Number) as [number, number, number];

const isoDay = (at: Date) => `${String(at.getUTCFullYear()).padStart(4, "0")}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;

function utcDay(year: number, month: number, date: number): Date {
  const at = new Date(0);
  at.setUTCFullYear(year, month, date);
  return at;
}

const weekdayOf = (day: string) => {
  const [year, month, date] = partsOf(day);
  return utcDay(year, month - 1, date).getUTCDay();
};

export function daysAfter(day: string, days: number): string {
  const [year, month, date] = partsOf(day);
  return isoDay(utcDay(year, month - 1, date + days));
}

function stepped(day: string, anchor: number, times: number): string {
  const [year, month] = partsOf(day);
  const last = utcDay(year, month - 1 + times + 1, 0).getUTCDate();
  return isoDay(utcDay(year, month - 1 + times, Math.min(anchor, last)));
}

function monthsBetween(day: string, later: string): number {
  const [year, month] = partsOf(day);
  const [laterYear, laterMonth] = partsOf(later);
  return (laterYear - year) * 12 + laterMonth - month;
}

const anchorOf = (reminder: Reminder, day: string) => reminder.anchor ?? partsOf(day)[2];

function* daysFrom(reminder: Reminder, day: string, from: string): Generator<string> {
  if (day >= from) yield day;
  if (reminder.repeat === "never") return;
  const after = day >= from ? daysAfter(day, 1) : from;
  if (reminder.repeat === "daily") {
    for (let next = after; ; next = daysAfter(next, 1)) yield next;
  }
  if (reminder.repeat === "weekly") {
    const chosen = reminder.days.filter(isWeekday);
    const picked = chosen.length > 0 ? chosen : [weekdayOf(day)];
    for (let next = after; ; next = daysAfter(next, 1)) if (picked.includes(weekdayOf(next))) yield next;
  }
  const anchor = anchorOf(reminder, day);
  for (let times = Math.max(1, monthsBetween(day, after)); ; times++) {
    const next = stepped(day, anchor, times);
    if (next >= after) yield next;
  }
}

const storedDay = (reminder: Reminder, timeZone: string) => localDateTime(reminder.at, timeZone).split(" ") as [string, string];

const instantOf = (reminder: Reminder, day: string, clock: string, timeZone: string) => zonedInstant(day, reminder.timed ? clock : "00:00", timeZone);

export function datesBetween(reminder: Reminder, from: string, to: string, timeZone: string): string[] {
  const [day, clock] = storedDay(reminder, timeZone);
  const dates: string[] = [];
  for (const next of daysFrom(reminder, day, from)) {
    if (next > to) break;
    dates.push(instantOf(reminder, next, clock, timeZone));
  }
  return dates;
}

export function nextReminder(reminder: Reminder, today: string, timeZone: string): Reminder {
  if (reminder.repeat === "never") return reminder;
  const [day, clock] = storedDay(reminder, timeZone);
  const next = daysFrom(reminder, day, daysAfter(day > today ? day : today, 1)).next().value as string;
  const anchor = reminder.repeat === "monthly" ? anchorOf(reminder, day) : null;
  return { ...reminder, at: instantOf(reminder, next, clock, timeZone), anchor: anchor !== null && partsOf(next)[2] !== anchor ? anchor : null };
}
