import { dayMs } from "../clock.js";
import { isCalendarDay } from "../days.js";
import { type Repeat, repeats } from "../fixed-lists.js";
import { isRecord } from "../parse.js";
import { type DayTime, readDayTime, whenText } from "./day-time.js";

export interface Reminder extends DayTime {
  repeat: Repeat;
  days: readonly number[];
  anchor: number | null;
  until?: string;
  every?: number;
}

export interface RepeatParts {
  days?: readonly number[];
  anchor?: number | null;
  until?: string | null;
  every?: number;
}

export const everyMax = 99;

export const isWeekday = (day: unknown): day is number => Number.isInteger(day) && (day as number) >= 0 && (day as number) <= 6;

export const isMonthDay = (day: unknown): day is number => Number.isInteger(day) && (day as number) >= 1 && (day as number) <= 31;

export const isEvery = (every: unknown): every is number => Number.isInteger(every) && (every as number) >= 1 && (every as number) <= everyMax;

export const isRepeat = (value: unknown): value is Repeat => repeats.values.some((entry) => entry.value === value);

const furthestBehindUtc = dayMs / 2;

const earliestDay = (when: DayTime): string => (when.timed ? new Date(Date.parse(when.at) - furthestBehindUtc).toISOString().slice(0, 10) : whenText(when));

export const endsInTime = (when: DayTime, until: string): boolean => until >= earliestDay(when);

export function reminderOf(when: DayTime, repeat: Repeat, { days = [], anchor = null, until = null, every = 1 }: RepeatParts = {}): Reminder {
  return {
    at: when.at,
    timed: when.timed,
    repeat,
    days: repeat === "weekly" ? [...new Set(days)].toSorted((a, b) => a - b) : [],
    anchor: repeat === "monthly" ? anchor : null,
    ...(repeat !== "never" && until !== null && { until }),
    ...(repeat !== "never" && every > 1 && { every }),
  };
}

export function readReminder(value: unknown): Reminder | null {
  const when = readDayTime(value);
  if (when === null || !isRecord(value)) return null;
  const days = Array.isArray(value.days) ? value.days.filter(isWeekday) : [];
  return reminderOf(when, isRepeat(value.repeat) ? value.repeat : "never", {
    days,
    anchor: isMonthDay(value.anchor) ? value.anchor : null,
    until: isCalendarDay(value.until) ? value.until : null,
    every: isEvery(value.every) ? value.every : 1,
  });
}

export const isRepeatingReminder = (value: unknown): boolean => (readReminder(value)?.repeat ?? "never") !== "never";

export function rescheduled(last: Reminder | null, when: DayTime, sameDay: boolean): Reminder {
  if (last === null) return reminderOf(when, "never");
  const until = last.until !== undefined && endsInTime(when, last.until) ? last.until : null;
  return reminderOf(when, last.repeat, { ...last, anchor: sameDay ? last.anchor : null, until });
}

export const repeatedAs = (last: Reminder, repeat: Repeat, days: readonly number[] = last.days): Reminder =>
  reminderOf(last, repeat, { ...last, days, anchor: repeat === last.repeat ? last.anchor : null });
