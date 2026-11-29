import { type Repeat, repeats } from "../fixed-lists.js";
import { isRecord } from "../parse.js";
import { type DayTime, readDayTime } from "./day-time.js";

export interface Reminder extends DayTime {
  repeat: Repeat;
  days: readonly number[];
  anchor: number | null;
}

export const isWeekday = (day: unknown): day is number => Number.isInteger(day) && (day as number) >= 0 && (day as number) <= 6;

export const isMonthDay = (day: unknown): day is number => Number.isInteger(day) && (day as number) >= 1 && (day as number) <= 31;

export const isRepeat = (value: unknown): value is Repeat => repeats.values.some((entry) => entry.value === value);

export function reminderOf(when: DayTime, repeat: Repeat, days: readonly number[] = [], anchor: number | null = null): Reminder {
  return {
    at: when.at,
    timed: when.timed,
    repeat,
    days: repeat === "weekly" ? [...new Set(days)].toSorted((a, b) => a - b) : [],
    anchor: repeat === "monthly" ? anchor : null,
  };
}

export function readReminder(value: unknown): Reminder | null {
  const when = readDayTime(value);
  if (when === null || !isRecord(value)) return null;
  const days = Array.isArray(value.days) ? value.days.filter(isWeekday) : [];
  return reminderOf(when, isRepeat(value.repeat) ? value.repeat : "never", days, isMonthDay(value.anchor) ? value.anchor : null);
}

export function rescheduled(last: Reminder | null, when: DayTime, sameDay: boolean): Reminder {
  return last === null ? reminderOf(when, "never") : reminderOf(when, last.repeat, last.days, sameDay ? last.anchor : null);
}

export const repeatedAs = (last: Reminder, repeat: Repeat, days: readonly number[] = last.days): Reminder =>
  reminderOf(last, repeat, days, repeat === last.repeat ? last.anchor : null);
