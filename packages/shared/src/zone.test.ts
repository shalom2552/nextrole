import { expect, test } from "vitest";
import { isTimeZone, zonedDay, zonedInstant } from "./zone.js";

test("isTimeZone accepts IANA names only", () => {
  expect(isTimeZone("Europe/Berlin")).toBe(true);
  expect(isTimeZone("Mars/Base")).toBe(false);
  expect(isTimeZone(3)).toBe(false);
});

test("a zone's day and wall time follow its offset on both sides of a DST change", () => {
  expect(zonedDay(new Date("2026-11-01T03:59:00.000Z"), "America/New_York")).toBe("2026-10-31");
  expect(zonedDay(new Date("2026-11-01T04:00:00.000Z"), "America/New_York")).toBe("2026-11-01");
  expect(zonedInstant("2026-10-31", "08:30", "America/New_York")).toBe("2026-10-31T12:30:00.000Z");
  expect(zonedInstant("2026-11-01", "08:30", "America/New_York")).toBe("2026-11-01T13:30:00.000Z");
  expect(zonedInstant("2026-03-29", "08:30", "Europe/Berlin")).toBe("2026-03-29T06:30:00.000Z");
  expect(zonedInstant("2026-03-29", "00:00", "Europe/Berlin")).toBe("2026-03-28T23:00:00.000Z");
});

test("a wall time in a spring-forward gap is the later instant, as far past the gap's start as asked", () => {
  expect(zonedInstant("2026-03-08", "02:30", "America/New_York")).toBe("2026-03-08T07:30:00.000Z");
  expect(zonedInstant("2026-03-08", "02:00", "America/New_York")).toBe("2026-03-08T07:00:00.000Z");
  expect(zonedInstant("2026-03-29", "02:30", "Europe/Berlin")).toBe("2026-03-29T01:30:00.000Z");
  expect(zonedInstant("2026-03-29", "02:00", "Europe/Berlin")).toBe("2026-03-29T01:00:00.000Z");
  expect(zonedInstant("2026-10-04", "02:30", "Australia/Sydney")).toBe("2026-10-03T16:30:00.000Z");
});

test("a wall time a fall-back repeats is the earlier instant", () => {
  expect(zonedInstant("2026-11-01", "01:30", "America/New_York")).toBe("2026-11-01T05:30:00.000Z");
  expect(zonedInstant("2026-10-25", "02:30", "Europe/Berlin")).toBe("2026-10-25T00:30:00.000Z");
});
