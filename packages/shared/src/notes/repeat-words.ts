import { formatWeekdayOf } from "../copy/format.js";
import { records } from "../copy/records.js";
import type { Repeat } from "../fixed-lists.js";

const words = records.notes;

const everyDay = 7;

export function repeatWords(repeat: Repeat, days: readonly number[]): string | null {
  if (repeat === "never") return null;
  if (repeat !== "weekly" || days.length < 2) return words.repeats(repeat);
  if (days.length === everyDay) return words.repeats("daily");
  return words.repeatsOn(days.map((day) => formatWeekdayOf(day, "short")));
}
