import { dayMs } from "../clock.js";
import { dayNumber } from "../days.js";
import { localDay } from "../lists/filters.js";
import { type DayTime, whenText } from "./day-time.js";

export type DueGroup = "overdue" | "today" | "upcoming" | "none" | "done";

export function dueGroup(at: string | null, done: boolean, today: string, timeZone?: string): DueGroup {
  if (done) return "done";
  const day = at === null ? null : localDay(at, timeZone);
  if (day === null) return "none";
  if (day < today) return "overdue";
  return day === today ? "today" : "upcoming";
}

const dayRoom = 4 * dayMs;

export function dueKey(when: DayTime, timeZone?: string): number | null {
  const day = localDay(whenText(when), timeZone);
  if (day === null) return null;
  const number = dayNumber(day);
  return number * dayRoom + (when.timed ? dayMs + Date.parse(when.at) - number * dayMs : 0);
}
