import { formatWeekdayOf } from "../copy/format.js";
import { records } from "../copy/records.js";
import type { Repeat } from "../fixed-lists.js";

const words = records.notes;

const everyDay = 7;

export const readWeekdays = (value: unknown): readonly number[] => (Array.isArray(value) ? value.filter((day): day is number => Number.isInteger(day)) : []);

export function repeatWords(repeat: Repeat, weekdays: readonly number[]): string | null {
  if (repeat === "never") return null;
  if (repeat !== "weekly" || weekdays.length < 2) return words.repeats(repeat);
  if (weekdays.length === everyDay) return words.repeats("daily");
  return words.repeatsOn(weekdays.map((day) => formatWeekdayOf(day, "short")));
}
