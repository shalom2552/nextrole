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
}

export const isWeekday = (day: unknown): day is number => Number.isInteger(day) && (day as number) >= 0 && (day as number) <= 6;

export const isMonthDay = (day: unknown): day is number => Number.isInteger(day) && (day as number) >= 1 && (day as number) <= 31;

export const isRepeat = (value: unknown): value is Repeat => repeats.values.some((entry) => entry.value === value);

const furthestBehindUtc = dayMs / 2;

const earliestDay = (when: DayTime): string => (when.timed ? new Date(Date.parse(when.at) - furthestBehindUtc).toISOString().slice(0, 10) : whenText(when));

export const endsInTime = (when: DayTime, until: string): boolean => until >= earliestDay(when);

export function reminderOf(when: DayTime, repeat: Repeat, days: readonly number[] = [], anchor: number | null = null, until: string | null = null): Reminder {
  return {
    at: when.at,
    timed: when.timed,
    repeat,
    days: repeat === "weekly" ? [...new Set(days)].toSorted((a, b) => a - b) : [],
    anchor: repeat === "monthly" ? anchor : null,
    ...(repeat !== "never" && until !== null && { until }),
  };
}

const untilOf = (reminder: Reminder): string | null => reminder.until ?? null;

export function readReminder(value: unknown): Reminder | null {
  const when = readDayTime(value);
  if (when === null || !isRecord(value)) return null;
  const days = Array.isArray(value.days) ? value.days.filter(isWeekday) : [];
  return reminderOf(when, isRepeat(value.repeat) ? value.repeat : "never", days, isMonthDay(value.anchor) ? value.anchor : null, isCalendarDay(value.until) ? value.until : null);
}

export const isRepeatingReminder = (value: unknown): boolean => (readReminder(value)?.repeat ?? "never") !== "never";

export function rescheduled(last: Reminder | null, when: DayTime, sameDay: boolean): Reminder {
  if (last === null || (last.until !== undefined && !endsInTime(when, last.until))) return reminderOf(when, "never");
  return reminderOf(when, last.repeat, last.days, sameDay ? last.anchor : null, untilOf(last));
}

export const repeatedAs = (last: Reminder, repeat: Repeat, days: readonly number[] = last.days): Reminder => reminderOf(last, repeat, days, repeat === last.repeat ? last.anchor : null, untilOf(last));
