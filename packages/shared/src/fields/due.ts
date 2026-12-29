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

export interface ToDo extends DayTime {
  made?: string | undefined;
}

const byMade = (a: ToDo, b: ToDo) => (a.made === b.made ? 0 : (a.made ?? "") < (b.made ?? "") ? -1 : 1);

export function toDoOrder(timeZone?: string): (a: ToDo, b: ToDo) => number {
  const keys = new WeakMap<ToDo, number>();
  const keyOf = (item: ToDo) => {
    const known = keys.get(item);
    if (known !== undefined) return known;
    const key = dueKey(item, timeZone) ?? 0;
    keys.set(item, key);
    return key;
  };
  return (a, b) => keyOf(a) - keyOf(b) || byMade(a, b);
}
