import { copy, localInstant } from "@nextrole/shared";
import { expect, test } from "vitest";
import { dayChoices, dayTimeOn, followUpAt } from "./days";

const days = (today: string) => dayChoices(today).map((choice) => choice.day);

test("the days count from today: tomorrow, in three days and the next Monday, each day once", () => {
  expect(days("2026-11-30")).toEqual(["2026-12-01", "2026-12-03", "2026-12-07"]);
  expect(days("2026-12-31")).toEqual(["2027-01-01", "2027-01-03", "2027-01-04"]);
  expect(dayChoices("2026-11-27").map((choice) => choice.label)).toEqual(["Tomorrow", "In 3 Days"]);
  expect(days("2026-11-27")).toEqual(["2026-11-28", "2026-11-30"]);
  expect(days("2026-12-06")).toEqual(["2026-12-07", "2026-12-09"]);
});

test("from a day ahead of today the days count from that day, a day, three days and a week later", () => {
  const later = dayChoices("2026-11-27", "2026-12-06");
  expect(later.map((choice) => choice.day)).toEqual(["2026-12-07", "2026-12-09", "2026-12-13"]);
  expect(later.map((choice) => choice.label)).toEqual([copy.dashboard.days.dayLater, copy.dashboard.days.daysLater(3), copy.dashboard.days.weekLater]);
  expect(dayChoices("2026-11-30", "2026-11-26")).toEqual(dayChoices("2026-11-30"));
  expect(dayChoices("2026-11-30", "2026-11-30")).toEqual(dayChoices("2026-11-30"));
});

test("a day keeps the time of the date it moves, and a new one is the whole day", () => {
  const kept = { at: localInstant("2026-11-20", 15, 45).toISOString(), timed: true };
  expect(dayTimeOn("2026-11-30", kept)).toEqual({ at: localInstant("2026-11-30", 15, 45).toISOString(), timed: true });
  expect(dayTimeOn("2026-11-30", { ...kept, timed: false })).toEqual({ at: localInstant("2026-11-30").toISOString(), timed: false });
  expect(dayTimeOn("2026-11-30", null)).toEqual({ at: localInstant("2026-11-30").toISOString(), timed: false });
});

test("a moved Follow-Up keeps its note, and a new one has none", () => {
  const at = { at: localInstant("2026-11-30").toISOString(), timed: false };
  expect(followUpAt(at, { at: localInstant("2026-11-20").toISOString(), timed: false, note: "Send her the updated resume." })).toEqual({ ...at, note: "Send her the updated resume." });
  expect(followUpAt(at, null)).toEqual({ ...at, note: null });
});
