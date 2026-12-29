import { afterEach, expect, test, vi } from "vitest";
import { placed } from "./controls";

afterEach(() => {
  vi.unstubAllEnvs();
});

const placedIn = (zone: string, time: string | null) => {
  vi.stubEnv("TZ", zone);
  return placed("2026-12-08", time);
};

test("a day-only date saves the same value west and east of UTC, so every zone reads the same day", () => {
  expect(placedIn("America/Los_Angeles", null)).toBe(placedIn("Pacific/Auckland", null));
});

test("a date with a time still saves that time where it was set", () => {
  expect(placedIn("America/Los_Angeles", "09:30")).toBe("2026-12-08T17:30:00.000Z");
});
