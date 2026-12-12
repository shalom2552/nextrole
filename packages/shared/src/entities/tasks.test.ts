import { describe, expect, test } from "vitest";
import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { resolveEntityType } from "../fields/custom-fields.js";
import { starterFields } from "../fields/starter-fields.js";
import { parseFieldValue } from "../fields/values.js";
import { defineEntityType } from "../entity-types.js";
import { columnFields, toggleColumn, visibleFields } from "../lists/columns.js";
import { listFieldsOf } from "../lists/fields.js";
import { doneRuleOf, libraryTypes } from "../registry.js";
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

  test("repeats, with an end day, as a Note's Reminder does", () => {
    if (!day) throw new Error("No day field.");
    const weekly = { ...once, repeat: "weekly", days: [1], until: "2027-01-31" };
    expect(parseFieldValue(day, weekly)).toEqual({ ok: true, value: weekly });
  });
});

describe("what a Task edit is called", () => {
  const label = (written: Record<string, unknown>) => taskType.editLabel?.(written, "Send the portfolio", {});

  test("a tick and an untick say so", () => {
    expect(label({ state: "done" })).toBe(records.tasks.markDone("Send the portfolio"));
    expect(label({ state: "open" })).toBe(records.tasks.markOpen("Send the portfolio"));
    expect(records.tasks.markOpen("Send the portfolio")).toBe("Task “Send the portfolio” reopened");
    expect([taskType.bulkLabel?.({ state: "done" }, 3), taskType.bulkLabel?.({ state: "open" }, 1), taskType.bulkLabel?.({ title: "x" }, 3)]).toEqual([
      "3 Tasks marked done",
      "1 Task marked open",
      undefined,
    ]);
  });

  test("Done on a repeating Task moves its day on and says done; a reopen that puts the day back says reopened", () => {
    const [earlier, later] = [
      { ...once, repeat: "daily" },
      { ...once, at: "2026-12-12T00:00:00.000Z", repeat: "daily" },
    ];
    expect(taskType.editLabel?.({ day: later, state: "open" }, "Water", { day: earlier, state: "open" })).toBe(records.tasks.markDone("Water"));
    expect(taskType.editLabel?.({ state: "open", day: earlier }, "Water", { day: later, state: "open" })).toBe(records.tasks.markOpen("Water"));
    expect(taskType.editLabel?.({ state: "open", day: earlier }, "Water", { day: earlier, state: "done" })).toBe(records.tasks.markOpen("Water"));
  });

  test("any other write keeps the field's own label", () => {
    expect(label({ title: "Send it" })).toBeUndefined();
    expect(label({ state: "done", title: "Send it" })).toBeUndefined();
  });
});

describe("which records are done", () => {
  test("a Task is done when ticked, with a day or without, a repeating one too, which keeps its repeat", () => {
    expect(taskType.done?.is({ state: "done", day: null })).toBe(true);
    expect(taskType.done?.is({ state: "done", day: once })).toBe(true);
    expect(taskType.done?.is({ state: "open", day: once })).toBe(false);
    expect(taskType.done?.is({ state: "done", day: { ...once, repeat: "daily" } })).toBe(true);
    expect(taskType.done?.is({ state: "open", day: { ...once, repeat: "daily" } })).toBe(false);
  });

  test("a Note is done only as a dated Reminder, a repeating one too", () => {
    expect(noteType.done?.is({ state: "done", reminder: once })).toBe(true);
    expect(noteType.done?.is({ state: "done", reminder: null })).toBe(false);
    expect(noteType.done?.is({ state: "done", reminder: { ...once, repeat: "weekly", days: [1] } })).toBe(true);
  });

  test("a date field finds its own type's rule, so a Task's Due reads the Task rule and a Note's Reminder the Note rule", () => {
    const reminder = noteType.fields.find((field) => field.key === "reminder");
    if (!day || !reminder) throw new Error("No dated fields.");
    expect(doneRuleOf(day)?.is({ state: "done", day: null })).toBe(true);
    expect(doneRuleOf(reminder)?.is({ state: "done", reminder: null })).toBe(false);
    expect(doneRuleOf(reminder)?.is({ state: "done", reminder: once })).toBe(true);
    const twin = defineEntityType({ ...noteType, slug: "twins", fields: noteType.fields as never, done: { reads: ["state"], is: () => true } });
    const twinReminder = twin.fields.find((field) => field.key === "reminder");
    expect(twinReminder && doneRuleOf(twinReminder)?.is({ state: "open", reminder: null })).toBe(true);
    expect(doneRuleOf(reminder)?.is({ state: "open", reminder: once })).toBe(false);
  });

  test("each rule names the fields it reads", () => {
    expect(taskType.done?.reads).toEqual(["state"]);
    expect(noteType.done?.reads).toEqual(["reminder", "state"]);
  });
});

test("a Task links one Application and one Contact through fields of its own type, which a fresh install does not add as starters", () => {
  const links = taskType.fields
    .filter((field) => field.kind === "relation")
    .map(({ key, kind, label, ...rest }) => ({ key, label, target: "target" in rest ? rest.target : null, several: "several" in rest ? rest.several : null }));
  expect(links).toEqual([
    { key: "application", label: terms.application.title.one, target: "applications", several: false },
    { key: "contact", label: terms.contact.title.one, target: "contacts", several: false },
  ]);
  expect(starterFields.tasks).toEqual([]);
});

test("Tasks sit beside Notes in the nav", () => {
  expect(libraryTypes.map((type) => type.slug)).toEqual(["notes", "tasks"]);
});

describe("the Tasks list's columns", () => {
  test("leave Status out by default, since the tick shows it, and still offer it", () => {
    const fields = listFieldsOf(resolveEntityType(taskType, []));
    expect(visibleFields(null, fields).map((field) => field.key)).toEqual(["title", "day", "application", "contact"]);
    expect(columnFields(fields).map((field) => field.key)).toContain("state");
    expect(visibleFields(["day", "state"], fields).map((field) => field.key)).toEqual(["title", "day", "state"]);
    expect(toggleColumn(null, fields, "state")).toEqual(["day", "state", "application", "contact"]);
  });
});
