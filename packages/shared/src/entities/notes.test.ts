import { describe, expect, test } from "vitest";
import { withImplied } from "../fields/entity-values.js";
import { changes } from "../copy/changes.js";
import { records } from "../copy/records.js";
import { isDated, isDoneReminder, isPinned, isRepeating, noteType, pinnedFirst, readNoteColor } from "./notes.js";

const once = { at: "2026-12-03T00:00:00.000Z", timed: false, repeat: "never", days: [], anchor: null };
const weekly = { ...once, repeat: "weekly" };

describe("which Notes are Reminders, repeating or done", () => {
  test.each([
    ["undated", { reminder: null, state: "open" }, false, false, false],
    ["undated with a stored Done", { reminder: null, state: "done" }, false, false, false],
    ["dated and open", { reminder: once, state: "open" }, true, false, false],
    ["dated and done", { reminder: once, state: "done" }, true, false, true],
    ["repeating with a stored Done", { reminder: weekly, state: "done" }, true, true, false],
    ["dated with no repeat in its value", { reminder: { at: once.at, timed: false }, state: "done" }, true, false, true],
  ])("%s", (_, values, dated, repeating, done) => {
    expect(isDated(values)).toBe(dated);
    expect(isRepeating(values)).toBe(repeating);
    expect(isDoneReminder(values)).toBe(done);
  });
});

describe("what a Note write implies", () => {
  test("a Reminder written without a State reopens the Note, whatever its repeat", () => {
    expect(withImplied(noteType, { reminder: once })).toEqual({ reminder: once, state: "open" });
    expect(withImplied(noteType, { reminder: weekly })).toEqual({ reminder: weekly, state: "open" });
  });

  test("a Reminder written beside a State keeps that State", () => {
    expect(withImplied(noteType, { reminder: once, state: "done" })).toEqual({ reminder: once, state: "done" });
  });

  test("removing the Reminder, or a write of other fields, leaves State alone", () => {
    expect(withImplied(noteType, { reminder: null })).toEqual({ reminder: null });
    expect(withImplied(noteType, { title: "Update CV" })).toEqual({ title: "Update CV" });
    expect(withImplied(noteType, { state: "done" })).toEqual({ state: "done" });
    expect(withImplied(noteType, { pinned: true })).toEqual({ pinned: true });
  });
});

describe("what a Note edit is called", () => {
  const label = (written: Record<string, unknown>, before: Record<string, unknown> = { reminder: once }) => noteType.editLabel?.(written, "Pay rent", before);

  test("Done and Not Done say so, a repeat Done too", () => {
    expect(label({ reminder: weekly, state: "open" })).toBe(records.notes.markDone.done("Pay rent"));
    expect(label({ state: "done" })).toBe(records.notes.markDone.done("Pay rent"));
    expect(label({ state: "open" })).toBe(records.notes.markNotDone.done("Pay rent"));
  });

  test("a changed Reminder keeps the field's own label; one over none says added; removing it says removed", () => {
    expect(label({ reminder: once })).toBeUndefined();
    expect(label({ reminder: once }, { reminder: null })).toBe(changes.partOf(records.notes.reminder, "Pay rent", "added"));
    expect(label({ reminder: null })).toBe(changes.removed(records.notes.reminder, "Pay rent"));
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

describe("a Note's color", () => {
  test("read only from a color id", () => {
    expect(readNoteColor("01a22860-cd55-78cf-9b02-d6f360776549")).toBe("01a22860-cd55-78cf-9b02-d6f360776549");
    expect(readNoteColor(null)).toBeNull();
    expect(readNoteColor(3)).toBeNull();
  });
});
