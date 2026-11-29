import { describe, expect, test } from "vitest";
import { withImplied } from "../fields/entity-values.js";
import { isDated, isDoneReminder, isRepeating, noteType } from "./notes.js";

const day = { at: "2026-12-03T00:00:00.000Z", timed: false };

describe("which Notes are Reminders, repeating or done", () => {
  test.each([
    ["undated", { reminder: null, repeat: "never", state: "open" }, false, false, false],
    ["undated with a stored Done", { reminder: null, repeat: "never", state: "done" }, false, false, false],
    ["dated and open", { reminder: day, repeat: "never", state: "open" }, true, false, false],
    ["dated and done", { reminder: day, repeat: "never", state: "done" }, true, false, true],
    ["repeating with a stored Done", { reminder: day, repeat: "weekly", state: "done" }, true, true, false],
    ["dated with no repeat value", { reminder: day, state: "done" }, true, false, true],
    ["repeat set while undated", { reminder: null, repeat: "daily", state: "open" }, false, false, false],
  ])("%s", (_, values, dated, repeating, done) => {
    expect(isDated(values)).toBe(dated);
    expect(isRepeating(values)).toBe(repeating);
    expect(isDoneReminder(values)).toBe(done);
  });
});

describe("what a Note write implies", () => {
  test("setting Repeat to anything but Never also writes State Open, even beside a sent Done", () => {
    for (const repeat of ["daily", "weekly", "monthly"]) {
      expect(withImplied(noteType, { repeat })).toEqual({ repeat, state: "open" });
      expect(withImplied(noteType, { repeat, state: "done" })).toEqual({ repeat, state: "open" });
    }
  });

  test("setting Repeat to Never leaves State alone", () => {
    expect(withImplied(noteType, { repeat: "never" })).toEqual({ repeat: "never" });
  });

  test("a new Reminder date reopens the Note, unless the same write sets State", () => {
    expect(withImplied(noteType, { reminder: day })).toEqual({ reminder: day, state: "open" });
    expect(withImplied(noteType, { reminder: day, state: "done" })).toEqual({ reminder: day, state: "done" });
  });

  test("clearing the date, or a write of other fields, leaves State alone", () => {
    expect(withImplied(noteType, { reminder: null })).toEqual({ reminder: null });
    expect(withImplied(noteType, { title: "Update CV" })).toEqual({ title: "Update CV" });
    expect(withImplied(noteType, { state: "done" })).toEqual({ state: "done" });
  });
});
