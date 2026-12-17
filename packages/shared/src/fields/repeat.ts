import { dayNumber, dayParts, daysAfter, lastDateOf, monthDay, type WeekStart, weekDays, weekdayOf } from "../days.js";
import { localDateTime, zonedInstant } from "../zone.js";
import { type DayTime, dayOnlyAt, whenText } from "./day-time.js";
import { isWeekday, type Reminder, reminderOf } from "./reminder.js";

function stepped(day: string, anchor: number, times: number): string {
  const [year, month] = dayParts(day);
  return monthDay(year, month - 1 + times, Math.min(anchor, lastDateOf(year, month - 1 + times)));
}

export const monthAfter = (day: string): string => stepped(day, dayParts(day)[2], 1);

function monthsBetween(day: string, later: string): number {
  const [year, month] = dayParts(day);
  const [laterYear, laterMonth] = dayParts(later);
  return (laterYear - year) * 12 + laterMonth - month;
}

const anchorOf = (reminder: Reminder, day: string) => reminder.anchor ?? dayParts(day)[2];

const weekIndex = (day: string, weekStart: WeekStart) => Math.floor((dayNumber(day) + (weekStart === "monday" ? 3 : 4)) / weekDays);

const onStep = (from: number, to: number, every: number) => (to - from) % every === 0;

function* laterDays(reminder: Reminder, day: string, after: string, weekStart: WeekStart): Generator<string> {
  const every = reminder.every ?? 1;
  if (reminder.repeat === "daily") {
    const late = (dayNumber(after) - dayNumber(day)) % every;
    for (let next = daysAfter(after, late === 0 ? 0 : every - late); ; next = daysAfter(next, every)) yield next;
  }
  if (reminder.repeat === "weekly") {
    const chosen = reminder.days.filter(isWeekday);
    const picked = chosen.length > 0 ? chosen : [weekdayOf(day)];
    const week = weekIndex(day, weekStart);
    for (let next = after; ; next = daysAfter(next, 1)) if (picked.includes(weekdayOf(next)) && onStep(week, weekIndex(next, weekStart), every)) yield next;
  }
  const anchor = anchorOf(reminder, day);
  for (let times = Math.max(every, Math.floor(monthsBetween(day, after) / every) * every); ; times += every) {
    const next = stepped(day, anchor, times);
    if (next >= after) yield next;
  }
}

function* daysFrom(reminder: Reminder, day: string, from: string, weekStart: WeekStart): Generator<string> {
  if (day >= from) yield day;
  if (reminder.repeat === "never") return;
  for (const next of laterDays(reminder, day, day >= from ? daysAfter(day, 1) : from, weekStart)) {
    if (reminder.until !== undefined && next > reminder.until) return;
    yield next;
  }
}

const storedDay = (reminder: Reminder, timeZone: string): [string, string] => (reminder.timed ? (localDateTime(reminder.at, timeZone).split(" ") as [string, string]) : [whenText(reminder), "00:00"]);

const instantOf = (reminder: Reminder, day: string, clock: string, timeZone: string) => zonedInstant(day, reminder.timed ? clock : "00:00", timeZone);

export function* occurrencesFrom(reminder: Reminder, from: string, timeZone: string, weekStart: WeekStart): Generator<{ day: string; at: string }> {
  const [first, clock] = storedDay(reminder, timeZone);
  for (const day of daysFrom(reminder, first, from, weekStart)) yield { day, at: instantOf(reminder, day, clock, timeZone) };
}

export function datesBetween(reminder: Reminder, from: string, to: string, timeZone: string, weekStart: WeekStart): string[] {
  const dates: string[] = [];
  for (const { day, at } of occurrencesFrom(reminder, from, timeZone, weekStart)) {
    if (day > to) break;
    dates.push(at);
  }
  return dates;
}

export const reminderDay = (reminder: Reminder, timeZone: string): string => storedDay(reminder, timeZone)[0];

export const isOccurrence = (reminder: Reminder, day: string, timeZone: string, weekStart: WeekStart): boolean =>
  reminder.repeat !== "never" && datesBetween(reminder, day, day, timeZone, weekStart).length > 0;

export function reminderOn(reminder: Reminder, day: string, timeZone: string): Reminder {
  const [first, clock] = storedDay(reminder, timeZone);
  const anchor = reminder.repeat === "monthly" ? anchorOf(reminder, first) : null;
  return { ...reminder, at: reminder.timed ? instantOf(reminder, day, clock, timeZone) : dayOnlyAt(day), anchor: anchor !== null && dayParts(day)[2] !== anchor ? anchor : null };
}

export function occurrenceFrom(reminder: Reminder, day: string, timeZone: string, weekStart: WeekStart): string | null {
  const first = reminderDay(reminder, timeZone);
  if (first >= day) return first;
  const next = nextReminder(reminder, daysAfter(day, -1), timeZone, weekStart);
  return next && reminderDay(next, timeZone);
}

export function nextReminder(reminder: Reminder, today: string, timeZone: string, weekStart: WeekStart): Reminder | null {
  if (reminder.repeat === "never") return reminder;
  const day = reminderDay(reminder, timeZone);
  const found = daysFrom(reminder, day, daysAfter(day > today ? day : today, 1), weekStart).next();
  return found.done ? null : reminderOn(reminder, found.value, timeZone);
}

export const opensOn = (reminder: Reminder, today: string, timeZone: string, weekStart: WeekStart): string => occurrenceFrom(reminder, today, timeZone, weekStart) ?? reminderDay(reminder, timeZone);

const repeatOf = (reminder: Reminder) => JSON.stringify([reminder.repeat, reminder.days, reminder.anchor, reminder.every ?? 1]);

export const sameRepeat = (a: Reminder, b: Reminder): boolean => repeatOf(a) === repeatOf(b);

export const sameRule = (a: Reminder, b: Reminder): boolean => sameRepeat(a, b) && (a.until ?? null) === (b.until ?? null);

const weekdayBy = (weekday: number, by: number) => (((weekday + by) % weekDays) + weekDays) % weekDays;

export function movedRule(rule: Reminder, from: string, to: DayTime, timeZone: string): Reminder {
  const [first] = storedDay(rule, timeZone);
  const [day] = storedDay(reminderOf(to, "never"), timeZone);
  const by = dayNumber(day) - dayNumber(from);
  const anchor = rule.repeat === "monthly" ? anchorOf(rule, first) + by : null;
  const kept = anchor !== null && anchor >= 1 && anchor <= 31 && anchor !== dayParts(day)[2] ? anchor : null;
  return reminderOf(to, rule.repeat, { ...rule, days: rule.days.map((weekday) => weekdayBy(weekday, by)), anchor: kept });
}

export function onItsDays(rule: Reminder, timeZone: string, weekStart: WeekStart): Reminder {
  const [day] = storedDay(rule, timeZone);
  if (rule.repeat !== "weekly" || rule.days.length === 0 || rule.days.includes(weekdayOf(day))) return rule;
  const found = laterDays({ ...rule, every: 1 }, day, day, weekStart).next();
  return found.done ? rule : reminderOn(rule, found.value, timeZone);
}

export function dayOfTimes(reminder: Reminder, times: number, timeZone: string, weekStart: WeekStart): string {
  const { until: _, ...open } = reminder;
  const day = reminderDay(open, timeZone);
  let left = times;
  for (const next of daysFrom(open, day, day, weekStart)) if (--left <= 0) return next;
  return day;
}
