import { dayParts, daysAfter, lastDateOf, monthDay, weekdayOf } from "../days.js";
import { localDateTime, zonedInstant } from "../zone.js";
import { dayOnlyAt, whenText } from "./day-time.js";
import { isWeekday, type Reminder } from "./reminder.js";

function stepped(day: string, anchor: number, times: number): string {
  const [year, month] = dayParts(day);
  return monthDay(year, month - 1 + times, Math.min(anchor, lastDateOf(year, month - 1 + times)));
}

function monthsBetween(day: string, later: string): number {
  const [year, month] = dayParts(day);
  const [laterYear, laterMonth] = dayParts(later);
  return (laterYear - year) * 12 + laterMonth - month;
}

const anchorOf = (reminder: Reminder, day: string) => reminder.anchor ?? dayParts(day)[2];

function* laterDays(reminder: Reminder, day: string, after: string): Generator<string> {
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

function* daysFrom(reminder: Reminder, day: string, from: string): Generator<string> {
  if (day >= from) yield day;
  if (reminder.repeat === "never") return;
  for (const next of laterDays(reminder, day, day >= from ? daysAfter(day, 1) : from)) {
    if (reminder.until !== undefined && next > reminder.until) return;
    yield next;
  }
}

const storedDay = (reminder: Reminder, timeZone: string): [string, string] => (reminder.timed ? (localDateTime(reminder.at, timeZone).split(" ") as [string, string]) : [whenText(reminder), "00:00"]);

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

export function nextReminder(reminder: Reminder, today: string, timeZone: string): Reminder | null {
  if (reminder.repeat === "never") return reminder;
  const [day, clock] = storedDay(reminder, timeZone);
  const found = daysFrom(reminder, day, daysAfter(day > today ? day : today, 1)).next();
  if (found.done) return null;
  const next = found.value;
  const anchor = reminder.repeat === "monthly" ? anchorOf(reminder, day) : null;
  return { ...reminder, at: reminder.timed ? instantOf(reminder, next, clock, timeZone) : dayOnlyAt(next), anchor: anchor !== null && dayParts(next)[2] !== anchor ? anchor : null };
}
