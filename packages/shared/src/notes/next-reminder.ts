import { dayMs } from "../clock.js";
import type { DayTime } from "../fields/day-time.js";
import type { Repeat } from "../fixed-lists.js";
import { localDateTime, zonedInstant } from "../zone.js";

type RepeatStep = Exclude<Repeat, "never">;

const pad = (part: number) => String(part).padStart(2, "0");

const partsOf = (day: string) => day.split("-").map(Number) as [number, number, number];

const isoDay = (at: Date) => `${String(at.getUTCFullYear()).padStart(4, "0")}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;

function utcDay(year: number, month: number, date: number): Date {
  const at = new Date(0);
  at.setUTCFullYear(year, month, date);
  return at;
}

const dayNumber = (day: string) => {
  const [year, month, date] = partsOf(day);
  return utcDay(year, month - 1, date).getTime() / dayMs;
};

const weekdayOf = (day: string) => {
  const [year, month, date] = partsOf(day);
  return utcDay(year, month - 1, date).getUTCDay();
};

function daysAfter(day: string, days: number): string {
  const [year, month, date] = partsOf(day);
  return isoDay(utcDay(year, month - 1, date + days));
}

function nextPickedDay(day: string, today: string, weekdays: readonly number[]): string {
  const picked = weekdays.length > 0 ? weekdays : [weekdayOf(day)];
  const from = day > today ? day : today;
  let next = daysAfter(from, 1);
  while (!picked.includes(weekdayOf(next))) next = daysAfter(next, 1);
  return next;
}

type Step = { repeat: "daily" } | { repeat: "monthly"; anchor: number };

function stepped(day: string, step: Step, times: number): string {
  if (step.repeat === "daily") return daysAfter(day, times);
  const [year, month] = partsOf(day);
  const last = utcDay(year, month - 1 + times + 1, 0).getUTCDate();
  return isoDay(utcDay(year, month - 1 + times, Math.min(step.anchor, last)));
}

function firstTimes(day: string, { repeat }: Step, today: string): number {
  if (repeat === "monthly") {
    const [year, month] = partsOf(day);
    const [nowYear, nowMonth] = partsOf(today);
    return Math.max(1, (nowYear - year) * 12 + nowMonth - month);
  }
  return Math.max(1, dayNumber(today) - dayNumber(day) + 1);
}

export interface RepeatRule {
  repeat: RepeatStep;
  repeatDay: number | null;
  weekdays: readonly number[];
}

interface RepeatDone {
  reminder: DayTime;
  repeatDay: number | null;
}

function nextStepped(day: string, step: Step, today: string): string {
  let times = firstTimes(day, step, today);
  while (stepped(day, step, times) <= today) times++;
  return stepped(day, step, times);
}

function moved(reminder: DayTime, next: string, clock: string, timeZone: string, repeatDay: number | null): RepeatDone {
  return { reminder: { at: zonedInstant(next, reminder.timed ? clock : "00:00", timeZone), timed: reminder.timed }, repeatDay };
}

export function nextReminder(reminder: DayTime, rule: RepeatRule, today: string, timeZone: string): RepeatDone {
  const [day, clock] = localDateTime(reminder.at, timeZone).split(" ") as [string, string];
  if (rule.repeat === "weekly") return moved(reminder, nextPickedDay(day, today, rule.weekdays), clock, timeZone, null);
  if (rule.repeat === "daily") return moved(reminder, nextStepped(day, { repeat: "daily" }, today), clock, timeZone, null);
  const anchor = rule.repeatDay ?? partsOf(day)[2];
  const next = nextStepped(day, { repeat: "monthly", anchor }, today);
  return moved(reminder, next, clock, timeZone, partsOf(next)[2] !== anchor ? anchor : null);
}
