import { expect, test } from "vitest";
import { monthsAfter, monthStart, monthWeeks, weekOf, weekStartOf } from "./days.js";

test("a week starts on the Monday or Sunday on or before the day", () => {
  expect(weekStartOf("2026-12-07", "monday")).toBe("2026-12-07");
  expect(weekStartOf("2026-12-13", "monday")).toBe("2026-12-07");
  expect(weekStartOf("2026-12-13", "sunday")).toBe("2026-12-13");
  expect(weekStartOf("2026-12-12", "sunday")).toBe("2026-12-06");
});

test("a week is seven days from its start, across a year end", () => {
  expect(weekOf("2026-12-09", "monday")).toEqual({ from: "2026-12-07", to: "2026-12-13" });
  expect(weekOf("2027-01-01", "monday")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  expect(weekOf("2027-01-01", "sunday")).toEqual({ from: "2026-12-27", to: "2027-01-02" });
});

test("a month step keeps the date, ends on a short month's last day, and crosses years both ways", () => {
  expect(monthsAfter("2026-12-09", 1)).toBe("2027-01-09");
  expect(monthsAfter("2027-01-31", 1)).toBe("2027-02-28");
  expect(monthsAfter("2028-01-31", 1)).toBe("2028-02-29");
  expect(monthsAfter("2027-01-15", -1)).toBe("2026-12-15");
  expect(monthsAfter("2027-03-31", -1)).toBe("2027-02-28");
});

test("a month starts on its 1st", () => {
  expect(monthStart("2026-12-09")).toBe("2026-12-01");
  expect(monthStart("2027-01-01")).toBe("2027-01-01");
});

test("a month's weeks cover it whole: 5 or 6 weeks from the week start", () => {
  expect(monthWeeks("2026-12-18", "monday")).toEqual([
    { from: "2026-11-30", to: "2026-12-06" },
    { from: "2026-12-07", to: "2026-12-13" },
    { from: "2026-12-14", to: "2026-12-20" },
    { from: "2026-12-21", to: "2026-12-27" },
    { from: "2026-12-28", to: "2027-01-03" },
  ]);
  expect(monthWeeks("2026-08-10", "monday")).toHaveLength(6);
  expect(monthWeeks("2026-08-10", "monday")[0]).toEqual({ from: "2026-07-27", to: "2026-08-02" });
  expect(monthWeeks("2026-08-10", "monday").at(-1)).toEqual({ from: "2026-08-31", to: "2026-09-06" });
  expect(monthWeeks("2026-08-10", "sunday")).toHaveLength(6);
  expect(monthWeeks("2026-08-10", "sunday")[0]).toEqual({ from: "2026-07-26", to: "2026-08-01" });
  expect(monthWeeks("2026-02-03", "sunday")).toEqual([
    { from: "2026-02-01", to: "2026-02-07" },
    { from: "2026-02-08", to: "2026-02-14" },
    { from: "2026-02-15", to: "2026-02-21" },
    { from: "2026-02-22", to: "2026-02-28" },
  ]);
});
