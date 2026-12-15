import { formatDay, formatWeekdayOf, ordinal } from "../copy/format.js";
import { optionLists } from "../copy/option-lists.js";
import { records } from "../copy/records.js";
import { dayParts, weekDays, weekdayOf } from "../days.js";
import type { Reminder } from "./reminder.js";

const words = records.notes.rule;

const workWeek = [1, 2, 3, 4, 5].join();

type Rule = Pick<Reminder, "repeat" | "days" | "anchor" | "until" | "every">;

function ruleWords({ repeat, days, anchor, every = 1 }: Rule, day: string | undefined): string | null {
  if (repeat === "never") return null;
  const unit = words.every(every, words.units[repeat]);
  if (repeat === "daily") return every === 1 ? words.everyDay : unit;
  if (repeat === "monthly") {
    const date = anchor ?? (day && dayParts(day)[2]);
    return date ? words.onThe(unit, ordinal(date)) : unit;
  }
  const shown = days.length > 0 ? days : day ? [weekdayOf(day)] : [];
  if (every === 1 && shown.length === weekDays) return words.everyDay;
  if (every === 1 && shown.join() === workWeek) return words.everyWeekday;
  return shown.length > 0
    ? words.on(
        unit,
        shown.map((weekday) => formatWeekdayOf(weekday, "short")),
      )
    : unit;
}

export function repeatLabel(rule: Pick<Reminder, "repeat" | "every">): string {
  const every = rule.every ?? 1;
  if (rule.repeat === "never" || every === 1) return optionLists.fixed.repeats[rule.repeat];
  return words.every(every, words.units[rule.repeat]);
}

export function repeatWords(rule: Rule, day?: string): string | null {
  const text = ruleWords(rule, day);
  if (text === null || rule.until === undefined) return text;
  const year = day !== undefined && dayParts(day)[0] !== dayParts(rule.until)[0];
  return words.until(text, formatDay(rule.until, { month: "short", day: "numeric", ...(year && { year: "numeric" }) }));
}
