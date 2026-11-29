import { describe, expect, test } from "vitest";
import { nextReminder } from "./next-reminder.js";

const utc = "UTC";
const timed = (at: string) => ({ at, timed: true });
const dayOnly = (at: string) => ({ at, timed: false });
const rule = (repeat: "daily" | "weekly" | "monthly", repeatDay: number | null = null, weekdays: readonly number[] = []) => ({ repeat, repeatDay, weekdays });
const moved = (reminder: { at: string; timed: boolean }, repeatDay: number | null = null) => ({ reminder, repeatDay });

describe("the next date of a repeating Reminder", () => {
  test("daily moves to tomorrow, keeping the time", () => {
    expect(nextReminder(timed("2026-11-29T09:30:00.000Z"), rule("daily"), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T09:30:00.000Z")));
  });

  test("weekly moves a week, keeping the weekday", () => {
    expect(nextReminder(dayOnly("2026-11-29T00:00:00.000Z"), rule("weekly"), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-06T00:00:00.000Z")));
  });

  test("monthly keeps the day of the month", () => {
    expect(nextReminder(dayOnly("2026-11-15T00:00:00.000Z"), rule("monthly"), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-15T00:00:00.000Z")));
  });

  test("monthly on the 31st through a non-leap year: Feb 28 remembers the 31st, so March is the 31st again", () => {
    const february = nextReminder(dayOnly("2027-01-31T00:00:00.000Z"), rule("monthly"), "2027-01-31", utc);
    expect(february).toEqual(moved(dayOnly("2027-02-28T00:00:00.000Z"), 31));
    const march = nextReminder(february.reminder, rule("monthly", february.repeatDay), "2027-02-28", utc);
    expect(march).toEqual(moved(dayOnly("2027-03-31T00:00:00.000Z")));
    const april = nextReminder(march.reminder, rule("monthly", march.repeatDay), "2027-03-31", utc);
    expect(april).toEqual(moved(dayOnly("2027-04-30T00:00:00.000Z"), 31));
    expect(nextReminder(april.reminder, rule("monthly", april.repeatDay), "2027-04-30", utc)).toEqual(moved(dayOnly("2027-05-31T00:00:00.000Z")));
  });

  test("monthly on the 31st through a leap year: Feb 29, then the 31st again", () => {
    const february = nextReminder(timed("2028-01-31T08:00:00.000Z"), rule("monthly"), "2028-01-31", utc);
    expect(february).toEqual(moved(timed("2028-02-29T08:00:00.000Z"), 31));
    expect(nextReminder(february.reminder, rule("monthly", february.repeatDay), "2028-02-29", utc)).toEqual(moved(timed("2028-03-31T08:00:00.000Z")));
  });

  test("monthly on the 30th lands on Feb 28 and goes back to the 30th", () => {
    const february = nextReminder(dayOnly("2027-01-30T00:00:00.000Z"), rule("monthly"), "2027-01-30", utc);
    expect(february).toEqual(moved(dayOnly("2027-02-28T00:00:00.000Z"), 30));
    expect(nextReminder(february.reminder, rule("monthly", february.repeatDay), "2027-02-28", utc)).toEqual(moved(dayOnly("2027-03-30T00:00:00.000Z")));
  });

  test("monthly overdue by two months steps from the date set, so it does not clamp on the way", () => {
    expect(nextReminder(dayOnly("2027-01-31T00:00:00.000Z"), rule("monthly"), "2027-03-02", utc)).toEqual(moved(dayOnly("2027-03-31T00:00:00.000Z")));
  });

  test("a remembered day counts from the date set: an overdue Feb 28 that keeps the 31st skips to the next 31st or month's end", () => {
    expect(nextReminder(dayOnly("2027-02-28T00:00:00.000Z"), rule("monthly", 31), "2027-04-05", utc)).toEqual(moved(dayOnly("2027-04-30T00:00:00.000Z"), 31));
  });

  test("daily and weekly never remember a day", () => {
    expect(nextReminder(dayOnly("2027-01-31T00:00:00.000Z"), rule("weekly", 31), "2027-01-31", utc)).toEqual(moved(dayOnly("2027-02-07T00:00:00.000Z")));
    expect(nextReminder(dayOnly("2027-02-28T00:00:00.000Z"), rule("daily", 31), "2027-02-28", utc)).toEqual(moved(dayOnly("2027-03-01T00:00:00.000Z")));
  });

  test("overdue by many periods lands on the first date after today, skipping the missed ones", () => {
    expect(nextReminder(timed("2026-09-01T08:00:00.000Z"), rule("weekly"), "2026-11-29", utc)).toEqual(moved(timed("2026-12-01T08:00:00.000Z")));
    expect(nextReminder(timed("2024-11-29T08:00:00.000Z"), rule("daily"), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T08:00:00.000Z")));
  });

  test("a timed one later today still moves past today", () => {
    expect(nextReminder(timed("2026-11-29T22:00:00.000Z"), rule("daily"), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T22:00:00.000Z")));
  });

  test("one set ahead moves one period from its own date", () => {
    expect(nextReminder(dayOnly("2026-12-10T00:00:00.000Z"), rule("weekly"), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-17T00:00:00.000Z")));
  });

  test("keeps the wall-clock time across a daylight saving change", () => {
    const newYork = "America/New_York";
    expect(nextReminder(timed("2026-10-29T13:00:00.000Z"), rule("weekly"), "2026-10-29", newYork)).toEqual(moved(timed("2026-11-05T14:00:00.000Z")));
    expect(nextReminder(dayOnly("2026-10-29T04:00:00.000Z"), rule("weekly"), "2026-10-29", newYork)).toEqual(moved(dayOnly("2026-11-05T05:00:00.000Z")));
  });

  test("reads the day in the zone given, not UTC", () => {
    expect(nextReminder(timed("2026-11-30T03:00:00.000Z"), rule("daily"), "2026-11-29", "America/Los_Angeles")).toEqual(moved(timed("2026-12-01T03:00:00.000Z")));
  });
});

describe("the next date of a weekly Reminder on chosen days", () => {
  const sunday = 0;
  const monday = 1;
  const wednesday = 3;
  const friday = 5;
  const everyDay = [0, 1, 2, 3, 4, 5, 6];

  test("goes to the next chosen day across the end of the week", () => {
    expect(nextReminder(dayOnly("2026-12-04T00:00:00.000Z"), rule("weekly", null, [monday, friday]), "2026-12-04", utc)).toEqual(moved(dayOnly("2026-12-07T00:00:00.000Z")));
  });

  test("when today is a chosen day it still moves past today", () => {
    expect(nextReminder(dayOnly("2026-11-27T00:00:00.000Z"), rule("weekly", null, [sunday, wednesday]), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-02T00:00:00.000Z")));
  });

  test("an overdue one skips the chosen days it missed", () => {
    expect(nextReminder(timed("2026-11-02T08:00:00.000Z"), rule("weekly", null, [monday, wednesday, friday]), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T08:00:00.000Z")));
  });

  test("one chosen day goes to that day, counting from its own date when that is later than today", () => {
    expect(nextReminder(dayOnly("2026-11-29T00:00:00.000Z"), rule("weekly", null, [wednesday]), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-02T00:00:00.000Z")));
    expect(nextReminder(dayOnly("2026-12-03T00:00:00.000Z"), rule("weekly", null, [monday]), "2026-11-29", utc)).toEqual(moved(dayOnly("2026-12-07T00:00:00.000Z")));
  });

  test("all seven days moves to the next day, as daily does", () => {
    expect(nextReminder(timed("2026-11-29T09:30:00.000Z"), rule("weekly", null, everyDay), "2026-11-29", utc)).toEqual(moved(timed("2026-11-30T09:30:00.000Z")));
  });

  test("reads the weekday in the zone given, near midnight", () => {
    expect(nextReminder(timed("2026-11-30T03:00:00.000Z"), rule("weekly", null, [monday, wednesday]), "2026-11-29", "America/Los_Angeles")).toEqual(moved(timed("2026-12-01T03:00:00.000Z")));
    expect(nextReminder(timed("2026-11-29T16:00:00.000Z"), rule("weekly", null, [monday]), "2026-11-30", "Asia/Tokyo")).toEqual(moved(timed("2026-12-06T16:00:00.000Z")));
  });
});
