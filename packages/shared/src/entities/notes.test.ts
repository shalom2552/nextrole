import { describe, expect, test } from "vitest";
import { withImplied, withKept } from "../fields/entity-values.js";
import { changes } from "../copy/changes.js";
import { records } from "../copy/records.js";
import { isDated, isDoneReminder, isPinned, isRepeating, noteType, pinnedFirst, readNoteColor, readRepeatDay } from "./notes.js";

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
      const days = repeat === "weekly" ? {} : { weekdays: [] };
      expect(withImplied(noteType, { repeat })).toEqual({ repeat, state: "open", repeatDay: null, ...days });
      expect(withImplied(noteType, { repeat, state: "done" })).toEqual({ repeat, state: "open", repeatDay: null, ...days });
    }
  });

  test("setting Repeat to Never leaves State alone", () => {
    expect(withImplied(noteType, { repeat: "never" })).toEqual({ repeat: "never", repeatDay: null, weekdays: [] });
  });

  test("a new Reminder date reopens the Note, unless the same write sets State", () => {
    expect(withImplied(noteType, { reminder: day })).toEqual({ reminder: day, state: "open", repeatDay: null });
    expect(withImplied(noteType, { reminder: day, state: "done" })).toEqual({ reminder: day, state: "done", repeatDay: null });
  });

  test("clearing the date, or a write of other fields, leaves State alone", () => {
    expect(withImplied(noteType, { reminder: null })).toEqual({ reminder: null, repeatDay: null });
    expect(withImplied(noteType, { title: "Update CV" })).toEqual({ title: "Update CV" });
    expect(withImplied(noteType, { state: "done" })).toEqual({ state: "done" });
    expect(withImplied(noteType, { pinned: true })).toEqual({ pinned: true });
  });

  test("a date or Repeat the user sets forgets the remembered day, so the date's own day counts from then on", () => {
    expect(withImplied(noteType, { reminder: day }).repeatDay).toBeNull();
    expect(withImplied(noteType, { repeat: "monthly" }).repeatDay).toBeNull();
    expect(withImplied(noteType, { repeat: "weekly" }).repeatDay).toBeNull();
  });

  test("Repeat leaving Weekly forgets the chosen days; Weekly keeps them; choosing days moves nothing", () => {
    for (const repeat of ["never", "daily", "monthly"]) expect(withImplied(noteType, { repeat, weekdays: [1, 3] }).weekdays).toEqual([]);
    expect(withImplied(noteType, { repeat: "weekly", weekdays: [1, 3] }).weekdays).toEqual([1, 3]);
    expect(withImplied(noteType, { repeat: "weekly" })).not.toHaveProperty("weekdays");
    expect(withImplied(noteType, { weekdays: [1, 3] })).toEqual({ weekdays: [1, 3] });
  });

  test("a repeat Done names the day it keeps, so the write keeps it", () => {
    expect(withImplied(noteType, { reminder: day, repeatDay: 31 })).toEqual({ reminder: day, repeatDay: 31, state: "open" });
  });
});

describe("what an edit keeps from the stored Note, where the zone is known", () => {
  const zone = "Asia/Jerusalem";
  const at = (iso: string, timed = true) => ({ at: iso, timed });
  const anchored = { reminder: at("2027-02-28T07:00:00.000Z"), repeat: "monthly", repeatDay: 31, state: "open", weekdays: [] };
  const sent = (written: Record<string, unknown>, stored: Record<string, unknown> = anchored) => withImplied(noteType, withKept(noteType, written, stored, zone));

  test("a new time on the same day keeps the remembered day, so the next month is the 31st again", () => {
    expect(sent({ reminder: at("2027-02-28T15:30:00.000Z") }).repeatDay).toBe(31);
    expect(sent({ reminder: at("2027-02-28T21:30:00.000Z") }).repeatDay).toBe(31);
  });

  test("the same day entered again, or a time taken off, keeps it too", () => {
    expect(sent({ reminder: at("2027-02-28T07:00:00.000Z") }).repeatDay).toBe(31);
    expect(sent({ reminder: at("2027-02-27T22:00:00.000Z", false) }).repeatDay).toBe(31);
  });

  test("a new day forgets it, even one that is the same day in UTC", () => {
    expect(sent({ reminder: at("2027-02-27T07:00:00.000Z") }).repeatDay).toBeNull();
    expect(sent({ reminder: at("2027-02-28T23:30:00.000Z") }).repeatDay).toBeNull();
  });

  test("a Repeat change or a cleared date forgets it, whatever the day", () => {
    expect(sent({ repeat: "weekly" }).repeatDay).toBeNull();
    expect(sent({ reminder: at("2027-02-28T15:30:00.000Z"), repeat: "monthly" }).repeatDay).toBeNull();
    expect(sent({ reminder: null }).repeatDay).toBeNull();
  });

  test("a Note with no remembered day sends nothing more", () => {
    const plain = { ...anchored, repeatDay: null };
    expect(withKept(noteType, { reminder: at("2027-02-28T15:30:00.000Z") }, plain, zone)).toEqual({ reminder: at("2027-02-28T15:30:00.000Z") });
  });

  test("a new time on a weekly one clears no chosen day", () => {
    const weekly = { reminder: at("2027-02-28T07:00:00.000Z"), repeat: "weekly", repeatDay: null, state: "open", weekdays: [1, 3] };
    expect(sent({ reminder: at("2027-02-28T15:30:00.000Z") }, weekly)).not.toHaveProperty("weekdays");
  });

  test("a type with no rule, or no stored record, keeps nothing", () => {
    expect(withKept(noteType, { reminder: at("2027-02-28T15:30:00.000Z") }, undefined, zone)).toEqual({ reminder: at("2027-02-28T15:30:00.000Z") });
  });
});

describe("what a Note edit is called", () => {
  const label = (written: Record<string, unknown>) => noteType.editLabel?.(written, "Pay rent");

  test("a repeat Done reads as Done, like a one-time Done", () => {
    expect(label({ reminder: day, repeatDay: 31, state: "open" })).toBe(records.notes.markDone.done("Pay rent"));
    expect(label({ reminder: day, repeatDay: null, state: "open" })).toBe(records.notes.markDone.done("Pay rent"));
    expect(label({ state: "done" })).toBe(records.notes.markDone.done("Pay rent"));
  });

  test("a date the user sets keeps the field's own label, also when it keeps the remembered day", () => {
    expect(label({ reminder: day })).toBeUndefined();
    expect(label({ reminder: day, repeatDay: 31 })).toBe(changes.changed(records.notes.reminder, "Pay rent"));
  });

  test("Pin and Unpin say so", () => {
    expect(label({ pinned: true })).toBe(records.notes.pin.done("Pay rent"));
    expect(label({ pinned: false })).toBe(records.notes.pin.undone("Pay rent"));
  });
});

describe("pinned Notes", () => {
  test("only a stored true pins", () => {
    expect(isPinned({ pinned: true })).toBe(true);
    expect(isPinned({ pinned: false })).toBe(false);
    expect(isPinned({})).toBe(false);
  });

  test("pinned sort before the rest and keep the order they had otherwise", () => {
    const notes = [{ id: "a" }, { id: "b", pinned: true }, { id: "c" }, { id: "d", pinned: true }];
    expect(notes.toSorted(pinnedFirst).map((note) => note.id)).toEqual(["b", "d", "a", "c"]);
  });
});

describe("a Note's remembered day and color", () => {
  test("read only from a whole day and a color id", () => {
    expect(readRepeatDay(31)).toBe(31);
    expect(readRepeatDay(null)).toBeNull();
    expect(readRepeatDay("31")).toBeNull();
    expect(readNoteColor("01a22860-cd55-78cf-9b02-d6f360776549")).toBe("01a22860-cd55-78cf-9b02-d6f360776549");
    expect(readNoteColor(null)).toBeNull();
    expect(readNoteColor(3)).toBeNull();
  });
});
