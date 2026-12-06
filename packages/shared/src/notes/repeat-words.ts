import { formatWeekdayOf } from "../copy/format.js";
import { records } from "../copy/records.js";
import { weekDays } from "../days.js";
import type { Repeat } from "../fixed-lists.js";

const words = records.notes;

export function repeatWords(repeat: Repeat, days: readonly number[]): string | null {
  if (repeat === "never") return null;
  if (repeat !== "weekly" || days.length < 2) return words.repeats(repeat);
  if (days.length === weekDays) return words.repeats("daily");
  return words.repeatsOn(days.map((day) => formatWeekdayOf(day, "short")));
}
