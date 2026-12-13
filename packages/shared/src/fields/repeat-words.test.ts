import { describe, expect, test } from "vitest";
import { formatDay, formatWeekdayOf } from "../copy/format.js";
import { records } from "../copy/records.js";
import type { Repeat } from "../fixed-lists.js";
import { repeatLines, repeatWords } from "./repeat-words.js";

const words = records.notes.rule;
const short = (day: number) => formatWeekdayOf(day, "short");
const rule = (repeat: Repeat, parts: { days?: number[]; anchor?: number; every?: number; until?: string } = {}) => ({ repeat, days: [], anchor: null, ...parts });
const wednesday = "2026-12-09";
const units = words.units;

describe("the words for a repeat", () => {
  test("a one-time one has none", () => {
    expect(repeatWords(rule("never"), wednesday)).toBeNull();
  });

  test("daily reads every day or every N days", () => {
    expect(repeatWords(rule("daily"), wednesday)).toBe(words.everyDay);
    expect(repeatWords(rule("daily", { every: 3 }), wednesday)).toBe(words.every(3, units.daily));
    expect(words.every(3, units.daily)).toBe("Every 3 days");
  });

  test("weekly names its days in week order, or the date's own weekday when none are chosen", () => {
    expect(repeatWords(rule("weekly", { days: [1, 3], every: 2 }), wednesday)).toBe(words.on(words.every(2, units.weekly), [short(1), short(3)]));
    expect(repeatWords(rule("weekly", { days: [1, 3], every: 2 }), wednesday)).toBe("Every 2 weeks on Mon and Wed");
    expect(repeatWords(rule("weekly"), wednesday)).toBe(words.on(words.every(1, units.weekly), [short(3)]));
    expect(repeatWords(rule("weekly"))).toBe(words.every(1, units.weekly));
  });

  test("every week on Mon to Fri reads every weekday, and on all seven days every day", () => {
    expect(repeatWords(rule("weekly", { days: [1, 2, 3, 4, 5] }), wednesday)).toBe(words.everyWeekday);
    expect(repeatWords(rule("weekly", { days: [0, 1, 2, 3, 4, 5, 6] }), wednesday)).toBe(words.everyDay);
    expect(repeatWords(rule("weekly", { days: [1, 2, 3, 4, 5], every: 2 }), wednesday)).toBe(words.on(words.every(2, units.weekly), [1, 2, 3, 4, 5].map(short)));
  });

  test("monthly names the day of the month it keeps, else the date's own", () => {
    expect(repeatWords(rule("monthly"), wednesday)).toBe(words.onThe(words.every(1, units.monthly), "9th"));
    expect(repeatWords(rule("monthly", { anchor: 31, every: 2 }), "2027-02-28")).toBe("Every 2 months on the 31st");
    expect(repeatWords(rule("monthly", { anchor: 22 }))).toBe("Every month on the 22nd");
    expect(repeatWords(rule("monthly"))).toBe(words.every(1, units.monthly));
  });

  test("an end day follows, with its year only when it is not the date's year", () => {
    expect(repeatWords(rule("weekly", { days: [1, 3], every: 2, until: "2026-12-30" }), wednesday)).toBe(
      words.until("Every 2 weeks on Mon and Wed", formatDay("2026-12-30", { month: "short", day: "numeric" })),
    );
    expect(repeatWords(rule("daily", { until: "2027-01-30" }), wednesday)).toBe(words.until(words.everyDay, formatDay("2027-01-30", { month: "short", day: "numeric", year: "numeric" })));
  });
});

describe("the words for a repeat in two short lines", () => {
  test("a one-time one has none", () => {
    expect(repeatLines(rule("never"), wednesday)).toBeNull();
  });

  test("the first line is the beat and the second the days and the end", () => {
    expect(repeatLines(rule("weekly", { days: [1, 3], every: 2 }), wednesday)).toEqual({ beat: "Every 2 weeks", detail: "Mon, Wed" });
    expect(repeatLines(rule("weekly", { days: [1, 3], every: 2, until: "2027-01-30" }), wednesday)).toEqual({ beat: "Every 2 weeks", detail: "Mon, Wed, until Jan 30, 2027" });
    expect(repeatLines(rule("weekly"), wednesday)).toEqual({ beat: "Every week", detail: short(3) });
  });

  test("every day and every weekday need no days line", () => {
    expect(repeatLines(rule("daily"), wednesday)).toEqual({ beat: words.everyDay, detail: null });
    expect(repeatLines(rule("weekly", { days: [1, 2, 3, 4, 5] }), wednesday)).toEqual({ beat: words.everyWeekday, detail: null });
    expect(repeatLines(rule("daily", { every: 3, until: "2026-12-30" }), wednesday)).toEqual({ beat: "Every 3 days", detail: "Until Dec 30" });
  });

  test("monthly says the day it lands on", () => {
    expect(repeatLines(rule("monthly", { every: 2 }), wednesday)).toEqual({ beat: "Every 2 months", detail: "On the 9th" });
    expect(repeatLines(rule("monthly", { anchor: 31, until: "2027-03-31" }), "2027-01-31")).toEqual({ beat: "Every month", detail: "On the 31st, until Mar 31" });
  });
});
