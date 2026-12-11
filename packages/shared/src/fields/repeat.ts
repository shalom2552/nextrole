import { dayNumber, dayParts, daysAfter, lastDateOf, monthDay, weekDays, weekdayOf } from "../days.js";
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

const mondayWeek = (day: string) => Math.floor((dayNumber(day) + 3) / weekDays);

const onStep = (from: number, to: number, every: number) => (to - from) % every === 0;

function* laterDays(reminder: Reminder, day: string, after: string): Generator<string> {
  const every = reminder.every ?? 1;
  if (reminder.repeat === "daily") {
    const late = (dayNumber(after) - dayNumber(day)) % every;
    for (let next = daysAfter(after, late === 0 ? 0 : every - late); ; next = daysAfter(next, every)) yield next;
  }
  if (reminder.repeat === "weekly") {
    const chosen = reminder.days.filter(isWeekday);
    const picked = chosen.length > 0 ? chosen : [weekdayOf(day)];
    const week = mondayWeek(day);
    for (let next = after; ; next = daysAfter(next, 1)) if (picked.includes(weekdayOf(next)) && onStep(week, mondayWeek(next), every)) yield next;
  }
  const anchor = anchorOf(reminder, day);
  for (let times = Math.max(every, Math.floor(monthsBetween(day, after) / every) * every); ; times += every) {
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

export const reminderDay = (reminder: Reminder, timeZone: string): string => storedDay(reminder, timeZone)[0];

export const isOccurrence = (reminder: Reminder, day: string, timeZone: string): boolean => reminder.repeat !== "never" && datesBetween(reminder, day, day, timeZone).length > 0;

export function reminderOn(reminder: Reminder, day: string, timeZone: string): Reminder {
  const [first, clock] = storedDay(reminder, timeZone);
  const anchor = reminder.repeat === "monthly" ? anchorOf(reminder, first) : null;
  return { ...reminder, at: reminder.timed ? instantOf(reminder, day, clock, timeZone) : dayOnlyAt(day), anchor: anchor !== null && dayParts(day)[2] !== anchor ? anchor : null };
}

export function occurrenceFrom(reminder: Reminder, day: string, timeZone: string): string | null {
  const first = reminderDay(reminder, timeZone);
  if (first >= day) return first;
  const next = nextReminder(reminder, daysAfter(day, -1), timeZone);
  return next && reminderDay(next, timeZone);
}

export function nextReminder(reminder: Reminder, today: string, timeZone: string): Reminder | null {
  if (reminder.repeat === "never") return reminder;
  const day = reminderDay(reminder, timeZone);
  const found = daysFrom(reminder, day, daysAfter(day > today ? day : today, 1)).next();
  return found.done ? null : reminderOn(reminder, found.value, timeZone);
}

export function dayOfTimes(reminder: Reminder, times: number, timeZone: string): string {
  const { until: _, ...open } = reminder;
  const day = reminderDay(open, timeZone);
  let left = times;
  for (const next of daysFrom(open, day, day)) if (--left <= 0) return next;
  return day;
}
