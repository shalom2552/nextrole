import { describe, expect, test } from "vitest";
import type { WeekStart } from "../days.js";
import { zonedInstant, localDateTime } from "../zone.js";
import { reminderOf } from "./reminder.js";
import { datesBetween, dayOfTimes, monthAfter, movedRule, nextReminder, occurrenceFrom, onItsDays, opensOn, sameRepeat, sameRule } from "./repeat.js";

type When = { at: string; timed: boolean };
type Rule = { repeat: "daily" | "weekly" | "monthly"; anchor: number | null; days: readonly number[] };

const utc = "UTC";
const timed = (at: string) => ({ at, timed: true });
const dayOnly = (at: string) => ({ at, timed: false });
const rule = (repeat: Rule["repeat"], anchor: number | null = null, days: readonly number[] = []): Rule => ({ repeat, anchor, days });
const moved = (reminder: When, anchor: number | null = null) => ({ reminder, anchor });

function next(when: When, { repeat, anchor, days }: Rule, today: string, timeZone: string) {
  const found = nextReminder(reminderOf(when, repeat, { days, anchor }), today, timeZone, "monday");
  if (!found) throw new Error("no next date");
  const { at, timed, anchor: kept, repeat: still, days: chosen } = found;
  expect({ still, chosen }).toEqual({ still: repeat, chosen: repeat === "weekly" ? days : [] });
  return moved({ at, timed }, kept);
}

describe("the next date of a repeating Reminder", () => {
  test("daily moves to tomorrow, keeping the time", () => {
    expect(next(timed("2026-11-29T09:30:00.000Z"), rule("daily"), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T09:30:00.000Z")));
  });

  test("weekly moves a week, keeping the weekday", () => {
    expect(next(dayOnly("2026-11-29T00:00:00.000Z"), rule("weekly"), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-06T00:00:00.000Z")));
  });

  test("monthly keeps the day of the month", () => {
    expect(next(dayOnly("2026-11-15T00:00:00.000Z"), rule("monthly"), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-15T00:00:00.000Z")));
  });

  test("monthly on the 31st through a non-leap year: Feb 28 remembers the 31st, so March is the 31st again", () => {
    const february = next(dayOnly("2027-01-31T00:00:00.000Z"), rule("monthly"), "2027-01-31", utc);
    expect(february).toEqual(moved(dayOnly("2027-02-28T00:00:00.000Z"), 31));
    const march = next(february.reminder, rule("monthly", february.anchor), "2027-02-28", utc);
    expect(march).toEqual(moved(dayOnly("2027-03-31T00:00:00.000Z")));
    const april = next(march.reminder, rule("monthly", march.anchor), "2027-03-31", utc);
    expect(april).toEqual(moved(dayOnly("2027-04-30T00:00:00.000Z"), 31));
    expect(next(april.reminder, rule("monthly", april.anchor), "2027-04-30", utc)).toEqual(moved(dayOnly("2027-05-31T00:00:00.000Z")));
  });

  test("monthly on the 31st through a leap year: Feb 29, then the 31st again", () => {
    const february = next(timed("2028-01-31T08:00:00.000Z"), rule("monthly"), "2028-01-31", utc);
    expect(february).toEqual(moved(timed("2028-02-29T08:00:00.000Z"), 31));
    expect(next(february.reminder, rule("monthly", february.anchor), "2028-02-29", utc)).toEqual(moved(timed("2028-03-31T08:00:00.000Z")));
  });

  test("monthly on the 30th lands on Feb 28 and goes back to the 30th", () => {
    const february = next(dayOnly("2027-01-30T00:00:00.000Z"), rule("monthly"), "2027-01-30", utc);
    expect(february).toEqual(moved(dayOnly("2027-02-28T00:00:00.000Z"), 30));
    expect(next(february.reminder, rule("monthly", february.anchor), "2027-02-28", utc)).toEqual(moved(dayOnly("2027-03-30T00:00:00.000Z")));
  });

  test("monthly overdue by two months steps from the date set, so it does not clamp on the way", () => {
    expect(next(dayOnly("2027-01-31T00:00:00.000Z"), rule("monthly"), "2027-03-02", utc)).toEqual(moved(dayOnly("2027-03-31T00:00:00.000Z")));
  });

  test("a remembered day counts from the date set: an overdue Feb 28 that keeps the 31st skips to the next 31st or month's end", () => {
    expect(next(dayOnly("2027-02-28T00:00:00.000Z"), rule("monthly", 31), "2027-04-05", utc)).toEqual(moved(dayOnly("2027-04-30T00:00:00.000Z"), 31));
  });

  test("daily and weekly never remember a day", () => {
    expect(next(dayOnly("2027-01-31T00:00:00.000Z"), rule("weekly", 31), "2027-01-31", utc)).toEqual(moved(dayOnly("2027-02-07T00:00:00.000Z")));
    expect(next(dayOnly("2027-02-28T00:00:00.000Z"), rule("daily", 31), "2027-02-28", utc)).toEqual(moved(dayOnly("2027-03-01T00:00:00.000Z")));
  });

  test("overdue by many periods lands on the first date after today, skipping the missed ones", () => {
    expect(next(timed("2026-09-01T08:00:00.000Z"), rule("weekly"), "2026-11-29", utc)).toEqual(moved(timed("2026-12-01T08:00:00.000Z")));
    expect(next(timed("2024-11-29T08:00:00.000Z"), rule("daily"), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T08:00:00.000Z")));
  });

  test("a timed one later today still moves past today", () => {
    expect(next(timed("2026-11-29T22:00:00.000Z"), rule("daily"), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T22:00:00.000Z")));
  });

  test("one set ahead moves one period from its own date", () => {
    expect(next(dayOnly("2026-12-10T00:00:00.000Z"), rule("weekly"), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-17T00:00:00.000Z")));
  });

  test("keeps the wall-clock time across a daylight saving change", () => {
    const newYork = "America/New_York";
    expect(next(timed("2026-10-29T13:00:00.000Z"), rule("weekly"), "2026-10-29", newYork)).toEqual(moved(timed("2026-11-05T14:00:00.000Z")));
    expect(next(dayOnly("2026-10-29T00:00:00.000Z"), rule("weekly"), "2026-10-29", newYork)).toEqual(moved(dayOnly("2026-11-05T00:00:00.000Z")));
  });

  test("reads the day in the zone given, not UTC", () => {
    expect(next(timed("2026-11-30T03:00:00.000Z"), rule("daily"), "2026-11-29", "America/Los_Angeles")).toEqual(moved(timed("2026-12-01T03:00:00.000Z")));
  });
});

describe("the next date of a weekly Reminder on chosen days", () => {
  const sunday = 0;
  const monday = 1;
  const wednesday = 3;
  const friday = 5;
  const everyDay = [0, 1, 2, 3, 4, 5, 6];

  test("goes to the next chosen day across the end of the week", () => {
    expect(next(dayOnly("2026-12-04T00:00:00.000Z"), rule("weekly", null, [monday, friday]), "2026-12-04", utc)).toEqual(moved(dayOnly("2026-12-07T00:00:00.000Z")));
  });

  test("when today is a chosen day it still moves past today", () => {
    expect(next(dayOnly("2026-11-27T00:00:00.000Z"), rule("weekly", null, [sunday, wednesday]), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-02T00:00:00.000Z")));
  });

  test("an overdue one skips the chosen days it missed", () => {
    expect(next(timed("2026-11-02T08:00:00.000Z"), rule("weekly", null, [monday, wednesday, friday]), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T08:00:00.000Z")));
  });

  test("one chosen day goes to that day, counting from its own date when that is later than today", () => {
    expect(next(dayOnly("2026-11-29T00:00:00.000Z"), rule("weekly", null, [wednesday]), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-02T00:00:00.000Z")));
    expect(next(dayOnly("2026-12-03T00:00:00.000Z"), rule("weekly", null, [monday]), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-07T00:00:00.000Z")));
  });

  test("all seven days moves to the next day, as daily does", () => {
    expect(next(timed("2026-11-29T09:30:00.000Z"), rule("weekly", null, everyDay), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T09:30:00.000Z")));
  });

  test("a one-time Reminder has no next date", () => {
    const once = reminderOf(dayOnly("2026-12-04T00:00:00.000Z"), "never");
    expect(nextReminder(once, "2026-12-04", utc, "monday")).toBe(once);
  });

  test("reads the weekday in the zone given, near midnight", () => {
    expect(next(timed("2026-11-30T03:00:00.000Z"), rule("weekly", null, [monday, wednesday]), "2026-11-29", "America/Los_Angeles")).toEqual(moved(timed("2026-12-01T03:00:00.000Z")));
    expect(next(timed("2026-11-29T16:00:00.000Z"), rule("weekly", null, [monday]), "2026-11-30", "Asia/Tokyo")).toEqual(moved(timed("2026-12-06T16:00:00.000Z")));
  });
});

describe("the dates of a Reminder in a range of days", () => {
  const zones = ["UTC", "America/New_York"];
  const monday = 1;
  const friday = 5;

  function dates(start: string, { repeat, anchor, days }: Rule | { repeat: "never"; anchor: null; days: readonly number[] }, from: string, to: string, timeZone: string, isTimed = true) {
    const [day, clock] = start.split(" ") as [string, string];
    const when = { at: zonedInstant(day, isTimed ? clock : "00:00", timeZone), timed: isTimed };
    return datesBetween(reminderOf(when, repeat, { days, anchor }), from, to, timeZone, "monday").map((at) => localDateTime(at, timeZone));
  }

  const once = { repeat: "never" as const, anchor: null, days: [] };

  test.each(zones)("daily answers every day of a week, keeping the time across a clock change (%s)", (zone) => {
    expect(dates("2026-10-28 09:30", rule("daily"), "2026-10-29", "2026-11-04", zone)).toEqual([
      "2026-10-29 09:30",
      "2026-10-30 09:30",
      "2026-10-31 09:30",
      "2026-11-01 09:30",
      "2026-11-02 09:30",
      "2026-11-03 09:30",
      "2026-11-04 09:30",
    ]);
  });

  test.each(zones)("weekly with no days chosen repeats on the stored weekday (%s)", (zone) => {
    expect(dates("2026-11-04 18:00", rule("weekly"), "2026-10-01", "2026-11-30", zone)).toEqual(["2026-11-04 18:00", "2026-11-11 18:00", "2026-11-18 18:00", "2026-11-25 18:00"]);
  });

  test.each(zones)("weekly on chosen days counts the stored date even when it is not a chosen day (%s)", (zone) => {
    const mondayFriday = rule("weekly", null, [monday, friday]);
    expect(dates("2026-12-02 08:00", mondayFriday, "2026-11-30", "2026-12-13", zone)).toEqual(["2026-12-02 08:00", "2026-12-04 08:00", "2026-12-07 08:00", "2026-12-11 08:00"]);
    expect(dates("2026-12-02 08:00", mondayFriday, "2026-12-03", "2026-12-07", zone)).toEqual(["2026-12-04 08:00", "2026-12-07 08:00"]);
  });

  test.each(zones)("monthly on the 31st clamps to each month's end and goes back to the 31st (%s)", (zone) => {
    expect(dates("2027-01-31 00:00", rule("monthly"), "2027-01-01", "2027-05-31", zone, false)).toEqual([
      "2027-01-31 00:00",
      "2027-02-28 00:00",
      "2027-03-31 00:00",
      "2027-04-30 00:00",
      "2027-05-31 00:00",
    ]);
    expect(dates("2027-01-31 00:00", rule("monthly"), "2027-03-01", "2027-04-30", zone, false)).toEqual(["2027-03-31 00:00", "2027-04-30 00:00"]);
  });

  test.each(zones)("monthly keeps a remembered day from a clamped stored date (%s)", (zone) => {
    expect(dates("2027-02-28 07:00", rule("monthly", 31), "2027-02-01", "2027-04-30", zone)).toEqual(["2027-02-28 07:00", "2027-03-31 07:00", "2027-04-30 07:00"]);
  });

  test.each(zones)("monthly on the 31st in a leap year lands on Feb 29 (%s)", (zone) => {
    expect(dates("2028-01-31 08:00", rule("monthly"), "2028-02-01", "2028-03-31", zone)).toEqual(["2028-02-29 08:00", "2028-03-31 08:00"]);
  });

  test.each(zones)("a range wholly before the stored date answers nothing (%s)", (zone) => {
    expect(dates("2026-12-10 09:00", rule("daily"), "2026-12-01", "2026-12-09", zone)).toEqual([]);
    expect(dates("2026-12-10 09:00", rule("weekly", null, [monday]), "2026-12-01", "2026-12-09", zone)).toEqual([]);
    expect(dates("2026-12-10 09:00", rule("monthly"), "2026-11-01", "2026-12-09", zone)).toEqual([]);
  });

  test.each(zones)("a range that ends before it starts answers nothing (%s)", (zone) => {
    expect(dates("2026-12-01 09:00", rule("daily"), "2026-12-05", "2026-12-04", zone)).toEqual([]);
  });

  test.each(zones)("a one-time Reminder answers its one date only when it is in the range (%s)", (zone) => {
    expect(dates("2026-12-04 09:00", once, "2026-12-01", "2026-12-07", zone)).toEqual(["2026-12-04 09:00"]);
    expect(dates("2026-12-04 09:00", once, "2026-12-04", "2026-12-04", zone)).toEqual(["2026-12-04 09:00"]);
    expect(dates("2026-12-04 09:00", once, "2026-12-05", "2026-12-11", zone)).toEqual([]);
    expect(dates("2026-12-04 09:00", once, "2026-11-27", "2026-12-03", zone)).toEqual([]);
  });

  test("a day-only one stays at local midnight across a clock change", () => {
    const newYork = "America/New_York";
    const reminder = reminderOf(dayOnly("2026-10-31T04:00:00.000Z"), "daily");
    expect(datesBetween(reminder, "2026-10-31", "2026-11-02", newYork, "monday")).toEqual(["2026-10-31T04:00:00.000Z", "2026-11-01T04:00:00.000Z", "2026-11-02T05:00:00.000Z"]);
  });

  test("reads the stored day in the zone given, not UTC", () => {
    const reminder = reminderOf(timed("2026-11-30T03:00:00.000Z"), "weekly");
    expect(datesBetween(reminder, "2026-11-29", "2026-12-06", "America/Los_Angeles", "monday")).toEqual(["2026-11-30T03:00:00.000Z", "2026-12-07T03:00:00.000Z"]);
  });

  test.each(zones)("a series set long ago answers only the dates in the range (%s)", (zone) => {
    expect(dates("1980-03-15 09:00", rule("daily"), "2026-12-07", "2026-12-13", zone)).toHaveLength(7);
    expect(dates("1980-03-15 09:00", rule("weekly", null, [monday, friday]), "2026-12-07", "2026-12-13", zone)).toEqual(["2026-12-07 09:00", "2026-12-11 09:00"]);
    expect(dates("1980-01-31 09:00", rule("monthly"), "2026-12-07", "2027-03-06", zone)).toEqual(["2026-12-31 09:00", "2027-01-31 09:00", "2027-02-28 09:00"]);
  });
});

describe("a repeat with an end day", () => {
  const zones = ["UTC", "America/New_York"];
  const monday = 1;
  const friday = 5;

  function ending(start: string, { repeat, anchor, days }: Rule, until: string, from: string, to: string, timeZone: string) {
    const [day, clock] = start.split(" ") as [string, string];
    const reminder = reminderOf({ at: zonedInstant(day, clock, timeZone), timed: true }, repeat, { days, anchor, until });
    return datesBetween(reminder, from, to, timeZone, "monday").map((at) => localDateTime(at, timeZone));
  }

  test.each(zones)("daily stops after its end day, which counts (%s)", (zone) => {
    expect(ending("2026-12-07 23:30", rule("daily"), "2026-12-09", "2026-12-07", "2026-12-13", zone)).toEqual(["2026-12-07 23:30", "2026-12-08 23:30", "2026-12-09 23:30"]);
  });

  test.each(zones)("weekly on chosen days stops at its end day (%s)", (zone) => {
    expect(ending("2026-12-07 09:00", rule("weekly", null, [monday, friday]), "2026-12-14", "2026-12-07", "2026-12-31", zone)).toEqual(["2026-12-07 09:00", "2026-12-11 09:00", "2026-12-14 09:00"]);
  });

  test.each(zones)("monthly stops at its end day (%s)", (zone) => {
    expect(ending("2027-01-31 09:00", rule("monthly"), "2027-03-30", "2027-01-01", "2027-12-31", zone)).toEqual(["2027-01-31 09:00", "2027-02-28 09:00"]);
  });

  test.each(zones)("a range wholly after the end day answers nothing, however long ago the series began (%s)", (zone) => {
    expect(ending("1980-03-15 09:00", rule("daily"), "2026-12-06", "2026-12-07", "2026-12-13", zone)).toEqual([]);
    expect(ending("1980-03-15 09:00", rule("daily"), "2026-12-09", "2026-12-07", "2026-12-13", zone)).toEqual(["2026-12-07 09:00", "2026-12-08 09:00", "2026-12-09 09:00"]);
  });

  test("the stored date counts even when the end day is before it", () => {
    expect(ending("2026-12-08 09:00", rule("daily"), "2026-12-07", "2026-12-07", "2026-12-13", utc)).toEqual(["2026-12-08 09:00"]);
  });

  test("the next date past the end day is none, and the last one before it still comes", () => {
    const daily = reminderOf(timed("2026-12-08T09:00:00.000Z"), "daily", { until: "2026-12-09" });
    expect(nextReminder(daily, "2026-12-08", utc, "monday")).toEqual({ ...daily, at: "2026-12-09T09:00:00.000Z" });
    expect(nextReminder(daily, "2026-12-09", utc, "monday")).toBeNull();
    expect(nextReminder({ ...daily, at: "2026-12-09T09:00:00.000Z" }, "2026-12-08", utc, "monday")).toBeNull();
    const weekly = reminderOf(dayOnly("2026-12-07T00:00:00.000Z"), "weekly", { days: [monday], until: "2026-12-13" });
    expect(nextReminder(weekly, "2026-12-07", utc, "monday")).toBeNull();
  });
});

describe("the first day of a repeat on or after a day", () => {
  const weekdays = reminderOf(timed("2026-11-30T09:00:00.000Z"), "weekly", { days: [1, 2, 3, 4, 5] });

  test("is that day when the repeat falls on it, else its next day", () => {
    expect(occurrenceFrom(weekdays, "2026-12-10", utc, "monday")).toBe("2026-12-10");
    expect(occurrenceFrom(weekdays, "2026-12-12", utc, "monday")).toBe("2026-12-14");
  });

  test("is the first day when the repeat starts later, and none once it has ended", () => {
    expect(occurrenceFrom(weekdays, "2026-11-01", utc, "monday")).toBe("2026-11-30");
    expect(occurrenceFrom({ ...weekdays, until: "2026-12-04" }, "2026-12-05", utc, "monday")).toBeNull();
  });
});

describe("a repeat every N days, weeks or months", () => {
  const zones = ["UTC", "America/New_York"];
  const sunday = 0;
  const monday = 1;
  const wednesday = 3;

  function every(start: string, repeat: Rule["repeat"], n: number, from: string, to: string, timeZone: string, parts: { days?: number[]; until?: string } = {}, weekStart: WeekStart = "monday") {
    const [day, clock] = start.split(" ") as [string, string];
    const reminder = reminderOf({ at: zonedInstant(day, clock, timeZone), timed: true }, repeat, { ...parts, every: n });
    return datesBetween(reminder, from, to, timeZone, weekStart).map((at) => localDateTime(at, timeZone).slice(0, 10));
  }

  test.each(zones)("every 3 days runs on across the end of the year (%s)", (zone) => {
    expect(every("2026-12-28 09:00", "daily", 3, "2026-12-29", "2027-01-07", zone)).toEqual(["2026-12-31", "2027-01-03", "2027-01-06"]);
  });

  test.each(zones)("every 2 weeks on Mon and Wed counts weeks from Monday, across the end of the year (%s)", (zone) => {
    expect(every("2026-12-23 09:00", "weekly", 2, "2026-12-20", "2027-01-24", zone, { days: [monday, wednesday] })).toEqual(["2026-12-23", "2027-01-04", "2027-01-06", "2027-01-18", "2027-01-20"]);
  });

  test.each(zones)("every 2 weeks on Sun and Mon counts weeks from the week start the settings give (%s)", (zone) => {
    const days = [sunday, monday];
    expect(every("2026-12-13 09:00", "weekly", 2, "2026-12-13", "2027-01-11", zone, { days }, "sunday")).toEqual(["2026-12-13", "2026-12-14", "2026-12-27", "2026-12-28", "2027-01-10", "2027-01-11"]);
    expect(every("2026-12-13 09:00", "weekly", 2, "2026-12-13", "2027-01-11", zone, { days }, "monday")).toEqual(["2026-12-13", "2026-12-21", "2026-12-27", "2027-01-04", "2027-01-10"]);
  });

  test("the next date of every 2 weeks follows the week start", () => {
    const weekly = reminderOf(dayOnly("2026-12-13T00:00:00.000Z"), "weekly", { days: [sunday, monday], every: 2 });
    expect(nextReminder(weekly, "2026-12-13", utc, "sunday")?.at).toBe("2026-12-14T00:00:00.000Z");
    expect(nextReminder(weekly, "2026-12-13", utc, "monday")?.at).toBe("2026-12-21T00:00:00.000Z");
  });

  test.each(zones)("every 2 weeks with no days chosen keeps the stored weekday (%s)", (zone) => {
    expect(every("2026-12-27 09:00", "weekly", 2, "2026-12-01", "2027-01-31", zone)).toEqual(["2026-12-27", "2027-01-10", "2027-01-24"]);
  });

  test.each(zones)("every 2 months on the 31st clamps to short months and goes back to the 31st (%s)", (zone) => {
    expect(every("2027-01-31 09:00", "monthly", 2, "2027-01-01", "2028-01-31", zone)).toEqual(["2027-01-31", "2027-03-31", "2027-05-31", "2027-07-31", "2027-09-30", "2027-11-30", "2028-01-31"]);
  });

  test.each(zones)("an end day stops every N, and counts when it is one of its days (%s)", (zone) => {
    expect(every("2026-12-07 09:00", "daily", 2, "2026-12-01", "2026-12-31", zone, { until: "2026-12-11" })).toEqual(["2026-12-07", "2026-12-09", "2026-12-11"]);
    expect(every("2026-12-07 09:00", "weekly", 2, "2026-12-01", "2027-01-31", zone, { until: "2027-01-03" })).toEqual(["2026-12-07", "2026-12-21"]);
  });

  test.each(zones)("a series set long ago lands on its own steps in the range (%s)", (zone) => {
    expect(every("1980-03-15 09:00", "daily", 3, "2026-12-07", "2026-12-13", zone)).toEqual(["2026-12-09", "2026-12-12"]);
    expect(every("1980-01-31 09:00", "monthly", 5, "2026-01-01", "2026-12-31", zone)).toEqual(["2026-04-30", "2026-09-30"]);
  });

  test("the next date skips to the next step", () => {
    const weekly = reminderOf(dayOnly("2026-12-07T00:00:00.000Z"), "weekly", { every: 2 });
    expect(nextReminder(weekly, "2026-12-07", utc, "monday")?.at).toBe("2026-12-21T00:00:00.000Z");
    const monthly = reminderOf(dayOnly("2027-01-31T00:00:00.000Z"), "monthly", { every: 2 });
    expect(nextReminder(monthly, "2027-01-31", utc, "monday")?.at).toBe("2027-03-31T00:00:00.000Z");
    const daily = reminderOf(dayOnly("2026-12-07T00:00:00.000Z"), "daily", { every: 3 });
    expect(nextReminder(daily, "2026-12-08", utc, "monday")?.at).toBe("2026-12-10T00:00:00.000Z");
  });
});

describe("the day a repeat lands on its Nth time", () => {
  test("counts the stored date as the first time and steps by every N", () => {
    const daily = reminderOf(dayOnly("2026-12-28T00:00:00.000Z"), "daily", { every: 3 });
    expect(dayOfTimes(daily, 1, utc, "monday")).toBe("2026-12-28");
    expect(dayOfTimes(daily, 3, utc, "monday")).toBe("2027-01-03");
    const weekly = reminderOf(timed("2026-12-23T09:00:00.000Z"), "weekly", { days: [1, 3], every: 2 });
    expect(dayOfTimes(weekly, 4, utc, "monday")).toBe("2027-01-18");
  });

  test("leaves out any end day the repeat had, and reads the day in the zone given", () => {
    const daily = reminderOf(dayOnly("2026-12-07T00:00:00.000Z"), "daily", { until: "2026-12-08" });
    expect(dayOfTimes(daily, 5, utc, "monday")).toBe("2026-12-11");
    expect(dayOfTimes(reminderOf(timed("2026-12-08T03:00:00.000Z"), "daily"), 2, "America/Los_Angeles", "monday")).toBe("2026-12-08");
  });
});

describe("a series moved or changed from one of its days", () => {
  test("a move to another day shifts the chosen weekdays and the day of the month by as many days", () => {
    const weekly = reminderOf(timed("2026-11-18T09:00:00.000Z"), "weekly", { days: [1, 3] });
    expect(movedRule(weekly, "2026-11-25", timed("2026-11-26T10:00:00.000Z"), utc)).toEqual(reminderOf(timed("2026-11-26T10:00:00.000Z"), "weekly", { days: [2, 4] }));
    expect(movedRule(weekly, "2026-11-23", timed("2026-11-22T10:00:00.000Z"), utc).days).toEqual([0, 2]);
    const monthly = reminderOf(timed("2026-10-15T09:00:00.000Z"), "monthly");
    expect(movedRule(monthly, "2026-12-15", timed("2026-12-16T09:00:00.000Z"), utc)).toEqual(reminderOf(timed("2026-12-16T09:00:00.000Z"), "monthly"));
    const thirtyFirst = reminderOf(timed("2026-10-31T09:00:00.000Z"), "monthly");
    expect(movedRule(thirtyFirst, "2026-11-30", timed("2026-11-30T11:00:00.000Z"), utc)).toEqual(reminderOf(timed("2026-11-30T11:00:00.000Z"), "monthly", { anchor: 31 }));
  });

  test("a weekly rule whose own day is not one of its weekdays starts on the next one", () => {
    const wednesday = reminderOf(timed("2026-11-25T09:00:00.000Z"), "weekly", { days: [1, 5] });
    expect(onItsDays(wednesday, utc, "monday")).toEqual({ ...wednesday, at: "2026-11-27T09:00:00.000Z" });
    const kept = reminderOf(timed("2026-11-27T09:00:00.000Z"), "weekly", { days: [1, 5] });
    expect(onItsDays(kept, utc, "monday")).toBe(kept);
  });

  test("every 2 weeks, it starts on the first chosen weekday on or after its day, and its weeks count from there", () => {
    const saturday = reminderOf(timed("2026-12-12T09:00:00.000Z"), "weekly", { days: [1, 3], every: 2 });
    const started = onItsDays(saturday, utc, "monday");
    expect(started.at).toBe("2026-12-14T09:00:00.000Z");
    expect(datesBetween(started, "2026-12-12", "2027-01-03", utc, "monday").map((at) => at.slice(0, 10))).toEqual(["2026-12-14", "2026-12-16", "2026-12-28", "2026-12-30"]);
    const thursday = reminderOf(dayOnly("2026-12-03T00:00:00.000Z"), "weekly", { days: [1], every: 2 });
    expect(onItsDays(thursday, utc, "monday").at).toBe("2026-12-07T00:00:00.000Z");
  });

  test("a series opens on its next day from today, or its first day once it has ended", () => {
    const daily = reminderOf(timed("2026-11-02T09:00:00.000Z"), "daily");
    expect(opensOn(daily, "2026-11-23", utc, "monday")).toBe("2026-11-23");
    expect(opensOn({ ...daily, until: "2026-11-10" }, "2026-11-23", utc, "monday")).toBe("2026-11-02");
  });

  test("two rules are the same repeat whatever their date, and the same rule only with the same end", () => {
    const weekly = reminderOf(timed("2026-11-18T09:00:00.000Z"), "weekly", { days: [1, 3] });
    const later = { ...weekly, at: "2026-12-02T10:00:00.000Z" };
    expect(sameRule(weekly, later)).toBe(true);
    expect(sameRepeat(weekly, { ...weekly, until: "2026-12-31" })).toBe(true);
    expect(sameRule(weekly, { ...weekly, until: "2026-12-31" })).toBe(false);
    expect(sameRepeat(weekly, { ...weekly, every: 2 })).toBe(false);
  });
});

describe("the day a month after a day", () => {
  test("keeps the date, or the month's last day when it has none", () => {
    expect(monthAfter("2026-12-11")).toBe("2027-01-11");
    expect(monthAfter("2027-01-31")).toBe("2027-02-28");
    expect(monthAfter("2028-01-30")).toBe("2028-02-29");
  });
});
