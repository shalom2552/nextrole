import { expect, test } from "vitest";
import { weekOf, weekStartOf } from "./days.js";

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
