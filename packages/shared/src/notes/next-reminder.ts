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

function stepped(day: string, repeat: "daily" | "monthly", times: number, anchor: number): string {
  if (repeat === "daily") return daysAfter(day, times);
  const [year, month] = partsOf(day);
  const last = utcDay(year, month - 1 + times + 1, 0).getUTCDate();
  return isoDay(utcDay(year, month - 1 + times, Math.min(anchor, last)));
}

function firstTimes(day: string, repeat: "daily" | "monthly", today: string): number {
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

export interface RepeatDone {
  reminder: DayTime;
  repeatDay: number | null;
}

function nextDay(day: string, { repeat, weekdays }: RepeatRule, today: string, anchor: number): string {
  if (repeat === "weekly") return nextPickedDay(day, today, weekdays);
  let times = firstTimes(day, repeat, today);
  while (stepped(day, repeat, times, anchor) <= today) times++;
  return stepped(day, repeat, times, anchor);
}

export function nextReminder(reminder: DayTime, rule: RepeatRule, today: string, timeZone: string): RepeatDone {
  const [day, clock] = localDateTime(reminder.at, timeZone).split(" ") as [string, string];
  const anchor = rule.repeat === "monthly" ? (rule.repeatDay ?? partsOf(day)[2]) : 0;
  const next = nextDay(day, rule, today, anchor);
  return {
    reminder: { at: zonedInstant(next, reminder.timed ? clock : "00:00", timeZone), timed: reminder.timed },
    repeatDay: rule.repeat === "monthly" && partsOf(next)[2] !== anchor ? anchor : null,
  };
}
