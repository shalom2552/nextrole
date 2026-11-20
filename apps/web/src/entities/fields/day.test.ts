import { copy } from "@nextrole/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import { formatDuration } from "./day";

const zone = process.env.TZ;

// New York moves its clocks forward on 2026-03-08 and back on 2026-11-01.
beforeEach(() => {
  process.env.TZ = "America/New_York";
});

afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

test("counts calendar days across a daylight saving change", () => {
  expect(new Date(2026, 2, 10, 9, 0).getTime() - new Date(2026, 2, 6, 9, 0).getTime()).toBe(95 * 3_600_000);
  expect(formatDuration(new Date(2026, 2, 6, 9, 0), new Date(2026, 2, 10, 9, 0))).toBe("4 days");
  expect(formatDuration(new Date(2026, 9, 30, 9, 0), new Date(2026, 10, 3, 9, 0))).toBe("4 days");
});

test("a day the clocks go forward is still a day", () => {
  expect(formatDuration(new Date(2026, 2, 7, 12, 0), new Date(2026, 2, 8, 12, 0))).toBe("1 day");
});

test("a day or more counts the dates it spans", () => {
  expect(formatDuration(new Date(2026, 4, 4, 10, 0), new Date(2026, 4, 8, 9, 0))).toBe("4 days");
});

test("under a day reads in hours, then minutes", () => {
  expect(formatDuration(new Date(2026, 4, 4, 23, 0), new Date(2026, 4, 5, 1, 30))).toBe("2 hours");
  expect(formatDuration(new Date(2026, 4, 4, 10, 0), new Date(2026, 4, 4, 10, 12))).toBe("12 minutes");
  expect(formatDuration(new Date(2026, 4, 4, 10, 0), new Date(2026, 4, 4, 10, 0, 30))).toBe(copy.records.fields.underAMinute);
});
