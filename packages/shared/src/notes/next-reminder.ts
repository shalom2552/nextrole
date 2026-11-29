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

function stepped(day: string, repeat: RepeatStep, times: number, anchor: number): string {
  const [year, month, date] = partsOf(day);
  if (repeat !== "monthly") return isoDay(utcDay(year, month - 1, date + times * (repeat === "weekly" ? 7 : 1)));
  const last = utcDay(year, month - 1 + times + 1, 0).getUTCDate();
  return isoDay(utcDay(year, month - 1 + times, Math.min(anchor, last)));
}

function firstTimes(day: string, repeat: RepeatStep, today: string): number {
  if (repeat === "monthly") {
    const [year, month] = partsOf(day);
    const [nowYear, nowMonth] = partsOf(today);
    return Math.max(1, (nowYear - year) * 12 + nowMonth - month);
  }
  return Math.max(1, Math.floor((dayNumber(today) - dayNumber(day)) / (repeat === "weekly" ? 7 : 1)) + 1);
}

export interface RepeatDone {
  reminder: DayTime;
  repeatDay: number | null;
}

export function nextReminder(reminder: DayTime, repeat: RepeatStep, today: string, timeZone: string, repeatDay: number | null): RepeatDone {
  const [day, clock] = localDateTime(reminder.at, timeZone).split(" ") as [string, string];
  const anchor = repeat === "monthly" ? (repeatDay ?? partsOf(day)[2]) : 0;
  let times = firstTimes(day, repeat, today);
  while (stepped(day, repeat, times, anchor) <= today) times++;
  const next = stepped(day, repeat, times, anchor);
  return {
    reminder: { at: zonedInstant(next, reminder.timed ? clock : "00:00", timeZone), timed: reminder.timed },
    repeatDay: repeat === "monthly" && partsOf(next)[2] !== anchor ? anchor : null,
  };
}
