import { expect, test } from "vitest";
import { copy, formatDays, formatTime } from "./copy/index.js";
import { readDate } from "./read-date.js";

const today = "2026-11-30";
const at = (year: number, month: number, day: number, hours = 15) => new Date(year, month - 1, day, hours, 5).toISOString();

test("near days read as words, before and after today", () => {
  expect(readDate(at(2026, 11, 30), today)).toBe(copy.common.when.today);
  expect(readDate(at(2026, 11, 29), today)).toBe(copy.common.when.yesterday);
  expect(readDate(at(2026, 12, 1), today)).toBe(copy.common.when.tomorrow);
  expect(readDate("2026-11-29", today)).toBe(copy.common.when.yesterday);
});

test("the coming week reads as a weekday, past days and later ones as a short day", () => {
  expect(readDate("2026-12-02", today)).toBe("Wednesday");
  expect(readDate("2026-12-06", today)).toBe("Sunday");
  expect(readDate("2026-12-07", today)).toBe("Dec 7");
  expect(readDate("2026-11-28", today)).toBe("Nov 28");
  expect(readDate("2026-11-24", today)).toBe("Nov 24");
});

test("with the date asked for, a day past the near words reads as a short weekday and date, the year only when not this year", () => {
  expect(readDate("2026-12-01", today, { dated: true })).toBe(copy.common.when.tomorrow);
  expect(readDate("2026-12-02", today, { dated: true })).toBe("Wed, Dec 2");
  expect(readDate("2026-11-24", today, { dated: true })).toBe("Tue, Nov 24");
  expect(readDate("2027-01-05", today, { dated: true })).toBe("Tue, Jan 5, 2027");
});

test("the year shows only when it is not this year", () => {
  expect(readDate("2026-01-01", today)).toBe("Jan 1");
  expect(readDate("2025-12-31", "2026-01-01")).toBe(copy.common.when.yesterday);
  expect(readDate("2025-12-27", "2026-01-01")).toBe("Dec 27, 2025");
  expect(readDate("2025-12-20", "2026-01-01")).toBe("Dec 20, 2025");
  expect(readDate("2027-01-05", today)).toBe("Jan 5, 2027");
});

test("a time follows the day when asked, and near words can be swapped", () => {
  const instant = at(2026, 11, 29);
  expect(readDate(instant, today, { time: true })).toBe(`${copy.common.when.yesterday}, ${formatTime(instant)}`);
  expect(readDate(instant, today, { near: { today: "today", yesterday: "yesterday", tomorrow: "tomorrow" } })).toBe("yesterday");
});

test("day counts read long, or short for tight spots", () => {
  expect(formatDays(1)).toBe("1 day");
  expect(formatDays(213)).toBe("213 days");
  expect(formatDays(213, "short")).toBe("213d");
});
