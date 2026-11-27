import { localInstant } from "@nextrole/shared";
import { expect, test } from "vitest";
import { dayChoices, followUpOn } from "./follow-up-days";

const days = (today: string) => dayChoices(today).map((choice) => choice.day);

test("the days count from today: tomorrow, in three days and the next Monday, each day once", () => {
  expect(days("2026-11-30")).toEqual(["2026-12-01", "2026-12-03", "2026-12-07"]);
  expect(days("2026-12-31")).toEqual(["2027-01-01", "2027-01-03", "2027-01-04"]);
  expect(dayChoices("2026-11-27").map((choice) => choice.label)).toEqual(["Tomorrow", "In 3 Days"]);
  expect(days("2026-11-27")).toEqual(["2026-11-28", "2026-11-30"]);
  expect(days("2026-12-06")).toEqual(["2026-12-07", "2026-12-09"]);
});

test("a day keeps a Follow-Up's time and note, and a new one is the whole day with no note", () => {
  const kept = { at: localInstant("2026-11-20", 15, 45).toISOString(), timed: true, note: "Send her the updated resume." };
  expect(followUpOn("2026-11-30", kept)).toEqual({ at: localInstant("2026-11-30", 15, 45).toISOString(), timed: true, note: "Send her the updated resume." });
  expect(followUpOn("2026-11-30", { ...kept, timed: false })).toEqual({ at: localInstant("2026-11-30").toISOString(), timed: false, note: kept.note });
  expect(followUpOn("2026-11-30", null)).toEqual({ at: localInstant("2026-11-30").toISOString(), timed: false, note: null });
});
