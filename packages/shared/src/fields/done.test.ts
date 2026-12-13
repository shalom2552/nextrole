import { describe, expect, test } from "vitest";
import { blockType } from "../entities/blocks.js";
import { noteType } from "../entities/notes.js";
import { taskType } from "../entities/tasks.js";
import { doneFieldsOf, doneValues, movesOnDone, reopenValues } from "./done.js";
import { reminderOf } from "./reminder.js";

const utc = "UTC";
const today = "2026-12-11";
const dayOnly = (day: string) => ({ at: `${day}T00:00:00.000Z`, timed: false });

describe("the fields a Done writes", () => {
  test("are the type's due field and its open or done state, read from the registry", () => {
    expect(doneFieldsOf(taskType)).toEqual({ due: "day", state: "state" });
    expect(doneFieldsOf(noteType)).toEqual({ due: "reminder", state: "state" });
    expect(doneFieldsOf(blockType)).toBeNull();
  });
});

describe.each([
  ["Task", taskType, "day"],
  ["Note", noteType, "reminder"],
] as const)("Done on a %s", (_, type, due) => {
  test("a one-time date, or none, only turns done", () => {
    expect(doneValues(type, reminderOf(dayOnly("2026-12-09"), "never"), today, utc, "monday")).toEqual({ values: { state: "done" }, next: null });
    expect(doneValues(type, null, today, utc, "monday")).toEqual({ values: { state: "done" }, next: null });
  });

  test("a daily date moves to tomorrow and stays open", () => {
    const next = reminderOf(dayOnly("2026-12-12"), "daily");
    expect(doneValues(type, reminderOf(dayOnly("2026-12-11"), "daily"), today, utc, "monday")).toEqual({ values: { [due]: next, state: "open" }, next });
  });

  test("an overdue weekly date skips the missed weeks and keeps its time", () => {
    const weekly = reminderOf({ at: "2026-11-20T17:00:00.000Z", timed: true }, "weekly", { days: [5] });
    const next = reminderOf({ at: "2026-12-18T17:00:00.000Z", timed: true }, "weekly", { days: [5] });
    expect(doneValues(type, weekly, today, utc, "monday")).toEqual({ values: { [due]: next, state: "open" }, next });
  });

  test("a date ahead of today moves to the one after it", () => {
    const next = reminderOf(dayOnly("2026-12-15"), "daily", { every: 3 });
    expect(doneValues(type, reminderOf(dayOnly("2026-12-12"), "daily", { every: 3 }), today, utc, "monday").next).toEqual(next);
  });

  test("a monthly date on the 31st goes to the last day of a short month, then back to the 31st", () => {
    const first = doneValues(type, reminderOf(dayOnly("2027-01-31"), "monthly"), "2027-01-31", utc, "monday").next;
    expect(first?.at).toBe("2027-02-28T00:00:00.000Z");
    expect(first && doneValues(type, first, "2027-02-28", utc, "monday").next?.at).toBe("2027-03-31T00:00:00.000Z");
  });

  test("with no date left before its end it turns done on the date it had, keeping its repeat", () => {
    const ending = reminderOf(dayOnly("2026-12-10"), "daily", { until: "2026-12-11", every: 2 });
    expect(doneValues(type, ending, today, utc, "monday")).toEqual({ values: { state: "done" }, next: null });
    expect(reopenValues(type, ending)).toEqual({ state: "open", [due]: ending });
    expect(doneValues(type, reminderOf(dayOnly("2026-12-11"), "daily", { until: "2026-12-12" }), today, utc, "monday").next?.at).toBe("2026-12-12T00:00:00.000Z");
  });

  test("only a repeating date moves on Done", () => {
    expect(movesOnDone(type, { [due]: reminderOf(dayOnly("2026-12-11"), "weekly") })).toBe(true);
    expect(movesOnDone(type, { [due]: reminderOf(dayOnly("2026-12-11"), "never") })).toBe(false);
    expect(movesOnDone(type, { [due]: null })).toBe(false);
  });
});

test("the change is named as done for a Task and a Note, whatever the Done writes", () => {
  const daily = reminderOf(dayOnly("2026-12-11"), "daily");
  const moved = doneValues(taskType, daily, today, utc, "monday").values;
  expect(taskType.editLabel?.(moved, "Water", { day: daily, state: "open" })).toBe(taskType.editLabel?.({ state: "done" }, "Water", {}));
  const ended = doneValues(noteType, reminderOf(dayOnly("2026-12-10"), "daily", { until: "2026-12-10" }), today, utc, "monday").values;
  expect(noteType.editLabel?.(ended, "Water", {})).toBe(noteType.editLabel?.({ state: "done" }, "Water", {}));
});
