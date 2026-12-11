import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { records } from "../copy/records.js";
import { resolveEntityType } from "../fields/custom-fields.js";
import { parseFieldValue } from "../fields/values.js";
import { columnFields, toggleColumn, visibleFields } from "../lists/columns.js";
import { listFieldsOf } from "../lists/fields.js";
import { entityTypes, isDoneFor, libraryTypes } from "../registry.js";
import { noteType } from "./notes.js";
import { taskType } from "./tasks.js";

const day = taskType.fields.find((field) => field.key === "day");
const once = { at: "2026-12-03T00:00:00.000Z", timed: false, repeat: "never", days: [], anchor: null };

describe("a Task's day", () => {
  test("takes a day, a day and time, or nothing", () => {
    if (!day) throw new Error("No day field.");
    expect(parseFieldValue(day, once)).toEqual({ ok: true, value: once });
    expect(parseFieldValue(day, { at: "2026-12-03T15:00:00.000Z", timed: true })).toEqual({ ok: true, value: { ...once, at: "2026-12-03T15:00:00.000Z", timed: true } });
    expect(parseFieldValue(day, null)).toEqual({ ok: true, value: null });
  });

  test("refuses a repeat, which a Note's Reminder takes", () => {
    if (!day) throw new Error("No day field.");
    expect(parseFieldValue(day, { ...once, repeat: "weekly", days: [1] })).toEqual({ ok: false, message: copy.fields.reminder.noRepeat(day.label) });
    const reminder = noteType.fields.find((field) => field.key === "reminder");
    if (!reminder) throw new Error("No reminder field.");
    expect(parseFieldValue(reminder, { ...once, repeat: "weekly", days: [1] }).ok).toBe(true);
  });
});

describe("what a Task edit is called", () => {
  const label = (written: Record<string, unknown>) => taskType.editLabel?.(written, "Send the portfolio", {});

  test("a tick and an untick say so", () => {
    expect(label({ state: "done" })).toBe(records.tasks.markDone("Send the portfolio"));
    expect(label({ state: "open" })).toBe(records.tasks.markNotDone("Send the portfolio"));
  });

  test("any other write keeps the field's own label", () => {
    expect(label({ title: "Send it" })).toBeUndefined();
    expect(label({ state: "done", title: "Send it" })).toBeUndefined();
  });
});

describe("which records are done", () => {
  test("a Task is done when ticked, with a day or without", () => {
    expect(taskType.done?.is({ state: "done", day: null })).toBe(true);
    expect(taskType.done?.is({ state: "done", day: once })).toBe(true);
    expect(taskType.done?.is({ state: "open", day: once })).toBe(false);
  });

  test("a Note is done only as a dated Reminder that does not repeat", () => {
    expect(noteType.done?.is({ state: "done", reminder: once })).toBe(true);
    expect(noteType.done?.is({ state: "done", reminder: null })).toBe(false);
    expect(noteType.done?.is({ state: "done", reminder: { ...once, repeat: "weekly", days: [1] } })).toBe(false);
  });

  test("a date field finds its own type's rule, so a Task's Due reads the Task rule and a Note's Reminder the Note rule", () => {
    const reminder = noteType.fields.find((field) => field.key === "reminder");
    if (!day || !reminder) throw new Error("No dated fields.");
    expect(isDoneFor(day, { state: "done", day: null })).toBe(true);
    expect(isDoneFor(reminder, { state: "done", reminder: null })).toBe(false);
    expect(isDoneFor(reminder, { state: "done", reminder: once })).toBe(true);
    const keys = entityTypes.flatMap((type) => type.fields.filter((field) => field.kind === "reminder").map((field) => field.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  test("each rule names the fields it reads", () => {
    expect(taskType.done?.reads).toEqual(["state"]);
    expect(noteType.done?.reads).toEqual(["reminder", "state"]);
  });
});

test("Tasks sit beside Notes in the nav", () => {
  expect(libraryTypes.map((type) => type.slug)).toEqual(["notes", "tasks"]);
});

describe("the Tasks list's columns", () => {
  test("leave Status out by default, since the tick shows it, and still offer it", () => {
    const fields = listFieldsOf(resolveEntityType(taskType, []));
    expect(visibleFields(null, fields).map((field) => field.key)).toEqual(["title", "day"]);
    expect(columnFields(fields).map((field) => field.key)).toContain("state");
    expect(visibleFields(["day", "state"], fields).map((field) => field.key)).toEqual(["title", "day", "state"]);
    expect(toggleColumn(null, fields, "state")).toEqual(["day", "state"]);
  });
});
