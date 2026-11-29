import { describe, expect, test } from "vitest";
import { nextReminder } from "./next-reminder.js";

const utc = "UTC";
const timed = (at: string) => ({ at, timed: true });
const dayOnly = (at: string) => ({ at, timed: false });

describe("the next date of a repeating Reminder", () => {
  test("daily moves to tomorrow, keeping the time", () => {
    expect(nextReminder(timed("2026-11-29T09:30:00.000Z"), "daily", "2026-11-29", utc)).toEqual(timed("2026-11-30T09:30:00.000Z"));
  });

  test("weekly moves a week, keeping the weekday", () => {
    expect(nextReminder(dayOnly("2026-11-29T00:00:00.000Z"), "weekly", "2026-11-29", utc)).toEqual(dayOnly("2026-12-06T00:00:00.000Z"));
  });

  test("monthly keeps the day of the month", () => {
    expect(nextReminder(dayOnly("2026-11-15T00:00:00.000Z"), "monthly", "2026-11-29", utc)).toEqual(dayOnly("2026-12-15T00:00:00.000Z"));
  });

  test("monthly clamps to the month's end, and the clamped day carries on from there", () => {
    const february = nextReminder(dayOnly("2027-01-31T00:00:00.000Z"), "monthly", "2027-01-31", utc);
    expect(february).toEqual(dayOnly("2027-02-28T00:00:00.000Z"));
    expect(nextReminder(february, "monthly", "2027-02-28", utc)).toEqual(dayOnly("2027-03-28T00:00:00.000Z"));
  });

  test("monthly overdue by two months steps from the date set, so it does not clamp on the way", () => {
    expect(nextReminder(dayOnly("2027-01-31T00:00:00.000Z"), "monthly", "2027-03-02", utc)).toEqual(dayOnly("2027-03-31T00:00:00.000Z"));
  });

  test("overdue by many periods lands on the first date after today, skipping the missed ones", () => {
    expect(nextReminder(timed("2026-09-01T08:00:00.000Z"), "weekly", "2026-11-29", utc)).toEqual(timed("2026-12-01T08:00:00.000Z"));
    expect(nextReminder(timed("2024-11-29T08:00:00.000Z"), "daily", "2026-11-29", utc)).toEqual(timed("2026-11-30T08:00:00.000Z"));
  });

  test("a timed one later today still moves past today", () => {
    expect(nextReminder(timed("2026-11-29T22:00:00.000Z"), "daily", "2026-11-29", utc)).toEqual(timed("2026-11-30T22:00:00.000Z"));
  });

  test("one set ahead moves one period from its own date", () => {
    expect(nextReminder(dayOnly("2026-12-10T00:00:00.000Z"), "weekly", "2026-11-29", utc)).toEqual(dayOnly("2026-12-17T00:00:00.000Z"));
  });

  test("keeps the wall-clock time across a daylight saving change", () => {
    const newYork = "America/New_York";
    expect(nextReminder(timed("2026-10-29T13:00:00.000Z"), "weekly", "2026-10-29", newYork)).toEqual(timed("2026-11-05T14:00:00.000Z"));
    expect(nextReminder(dayOnly("2026-10-29T04:00:00.000Z"), "weekly", "2026-10-29", newYork)).toEqual(dayOnly("2026-11-05T05:00:00.000Z"));
  });

  test("reads the day in the zone given, not UTC", () => {
    expect(nextReminder(timed("2026-11-30T03:00:00.000Z"), "daily", "2026-11-29", "America/Los_Angeles")).toEqual(timed("2026-12-01T03:00:00.000Z"));
  });
});
