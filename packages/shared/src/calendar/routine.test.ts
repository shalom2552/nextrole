import { describe, expect, test } from "vitest";
import { changeLabel } from "../change-labels.js";
import { copy } from "../copy/index.js";
import { blockType } from "../entities/blocks.js";
import type { EntityValues } from "../fields/entity-values.js";
import { datesBetween } from "../fields/repeat.js";
import { type Reminder, reminderOf } from "../fields/reminder.js";
import { leadMax } from "../lead.js";
import { isOccurrenceRefusal, occurrenceWrite } from "./occurrences.js";
import { hasRoutineOwn, parseRoutineCreate, parseRoutinePatch, type RoutineValues, routineDayNotes, routineEnd, routineOf, routinePartSync, routineStart, routineWrite } from "./routine.js";

const weekdays = [1, 2, 3, 4, 5];
const outreach: RoutineValues = { name: "Outreach", color: null, start: "09:00", end: "10:00", days: weekdays, remind: null, notes: null };

const stored = (id: string, at: string, end: string, days = weekdays, extra: Record<string, unknown> = {}) => ({
  id,
  values: {
    name: "Outreach",
    color: null,
    start: reminderOf({ at, timed: true }, "weekly", { days }),
    end,
    routine: true,
    series: null,
    seriesDay: null,
    skipped: false,
    remind: null,
    notes: null,
    links: [],
    ...extra,
  },
});

const since = stored("r", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z");

describe("routineStart", () => {
  test("starts on the first chosen weekday from today, today too even when its time has passed", () => {
    expect(routineStart({ ...outreach, days: [1, 3] }, "2026-12-15", "UTC")).toEqual({
      start: reminderOf({ at: "2026-12-16T09:00:00.000Z", timed: true }, "weekly", { days: [1, 3] }),
      end: "2026-12-16T10:00:00.000Z",
    });
    expect(routineStart(outreach, "2026-12-15", "UTC").start.at).toBe("2026-12-15T09:00:00.000Z");
  });

  test("an end at or before the start ends the next day", () => {
    expect(routineStart({ ...outreach, start: "23:00", end: "01:00" }, "2026-12-15", "UTC").end).toBe("2026-12-16T01:00:00.000Z");
  });

  test("keeps its wall clock across a DST change, and starts right on the day of one", () => {
    const made = routineStart(outreach, "2026-10-20", "Europe/Berlin");
    expect(made.start.at).toBe("2026-10-20T07:00:00.000Z");
    expect(datesBetween(made.start, "2026-10-26", "2026-10-26", "Europe/Berlin", "monday")).toEqual(["2026-10-26T08:00:00.000Z"]);
    expect(routineOf({ id: "r", values: { ...outreach, ...made } }, "Europe/Berlin")).toMatchObject({ start: "09:00", end: "10:00" });
    expect(routineStart({ ...outreach, days: [0] }, "2026-10-25", "Europe/Berlin").start.at).toBe("2026-10-25T08:00:00.000Z");
  });
});

describe("routineOf", () => {
  test("reads its clocks and days in the zone asked, over midnight too", () => {
    expect(routineOf(since, "UTC")).toEqual({ id: "r", ...outreach });
    expect(routineOf(since, "Asia/Jerusalem")).toMatchObject({ start: "11:00", end: "12:00" });
    expect(routineOf(stored("late", "2026-11-02T23:00:00.000Z", "2026-11-03T00:30:00.000Z"), "UTC")).toMatchObject({ start: "23:00", end: "00:30" });
  });
});

describe("routineWrite", () => {
  test("nothing different writes nothing", () => {
    expect(routineWrite(since, { name: "Outreach", start: "09:00", days: [5, 4, 3, 2, 1] }, "2026-12-15", "UTC")).toEqual({ kind: "none" });
  });

  test("with no past days the record changes in place, from today", () => {
    const fresh = stored("r", "2026-12-15T09:00:00.000Z", "2026-12-15T10:00:00.000Z");
    expect(routineWrite(fresh, { name: "Reach Out", start: "08:00" }, "2026-12-15", "UTC")).toEqual({
      kind: "update",
      live: { name: "Reach Out", color: null, remind: null, start: reminderOf({ at: "2026-12-15T08:00:00.000Z", timed: true }, "weekly", { days: weekdays }), end: "2026-12-15T10:00:00.000Z" },
    });
  });

  test("with past days the past splits off into an ended copy of the old values, and the record takes the new ones from today", () => {
    expect(routineWrite(since, { days: [2, 4] }, "2026-12-15", "UTC")).toEqual({
      kind: "split",
      ended: {
        name: "Outreach",
        color: null,
        start: reminderOf({ at: "2026-11-02T09:00:00.000Z", timed: true }, "weekly", { days: weekdays, until: "2026-12-14" }),
        end: "2026-11-02T10:00:00.000Z",
        routine: true,
      },
      live: { name: "Outreach", color: null, remind: null, start: reminderOf({ at: "2026-12-15T09:00:00.000Z", timed: true }, "weekly", { days: [2, 4] }), end: "2026-12-15T10:00:00.000Z" },
    });
  });

  test("Remind alone changes in place, past days or not, and an ended copy takes none", () => {
    const reminded = stored("r", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z", weekdays, { remind: 15 });
    expect(routineWrite(since, { remind: 15 }, "2026-12-15", "UTC")).toEqual({ kind: "update", live: { remind: 15 } });
    expect(routineWrite(reminded, { remind: null }, "2026-12-15", "UTC")).toEqual({ kind: "update", live: { remind: null } });
    expect(routineWrite(reminded, { remind: 15 }, "2026-12-15", "UTC")).toEqual({ kind: "none" });
    const split = routineWrite(reminded, { days: [2] }, "2026-12-15", "UTC");
    if (split.kind !== "split") throw new Error(`planned ${JSON.stringify(split)}`);
    expect(split.live.remind).toBe(15);
    expect(split.ended).not.toHaveProperty("remind");
  });

  test("an end at the start is refused", () => {
    expect(routineWrite(since, { end: "09:00" }, "2026-12-15", "UTC")).toEqual({ kind: "refused", message: copy.server.routine.lengthError });
  });
});

test("a Planner change is labeled by what it changed", () => {
  const label = (now: Partial<RoutineValues>) => changeLabel.routineChanged(outreach, { ...outreach, ...now });
  expect(label({ name: "Calls" })).toBe("“Outreach” renamed to “Calls”");
  expect(label({ days: [1, 2] })).toBe("Days of “Outreach” changed");
  expect(label({ days: [2, 3, 4, 5, 6] })).toBe("Routine block “Outreach” moved");
  expect(label({ start: "10:00", end: "11:00" })).toBe("Routine block “Outreach” moved");
  expect(label({ end: "11:00" })).toBe("Time of “Outreach” changed");
  expect(label({ remind: 15 })).toBe("Remind of “Outreach” changed");
  expect(label({ notes: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Call Dana" }] }] } })).toBe("Notes of “Outreach” changed");
  expect(label({ name: "Calls", end: "11:00" })).toBe("Routine block “Outreach” edited");
});

describe("routineEnd", () => {
  test("ends the day before today when it has past days, and deletes it when it has none", () => {
    expect(routineEnd(since, "2026-12-15", "UTC")).toEqual({ kind: "end", start: reminderOf({ at: "2026-11-02T09:00:00.000Z", timed: true }, "weekly", { days: weekdays, until: "2026-12-14" }) });
    expect(routineEnd(stored("r", "2026-12-15T09:00:00.000Z", "2026-12-15T10:00:00.000Z"), "2026-12-15", "UTC")).toEqual({ kind: "delete" });
  });
});

describe("parsing", () => {
  const words = copy.server.routine;
  const labels = copy.records.blocks;

  test("a new Routine Block needs a name, start, end and at least one day; days come back sorted once each", () => {
    expect(parseRoutineCreate({ name: "Outreach", color: null, start: "09:00", end: "10:00", days: [5, 1, 1], remind: null, notes: null })).toEqual({ ok: true, value: { ...outreach, days: [1, 5] } });
    const missing = parseRoutineCreate({});
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(Object.keys(missing.errors).toSorted()).toEqual(["days", "end", "name", "start"]);
  });

  test("each wrong value is named by its own message", () => {
    const refused = (input: unknown) => {
      const parsed = parseRoutinePatch(input);
      return parsed.ok ? null : parsed.message;
    };
    expect(refused({ start: "9:00" })).toBe(words.clockError(labels.start));
    expect(refused({ end: "24:00" })).toBe(words.clockError(labels.end));
    expect(refused({ days: [7] })).toBe(words.daysError(labels.days));
    expect(refused({ days: [] })).toBe(words.noDaysError(copy.records.blocks.days));
    expect(refused({ start: "09:00", end: "09:00" })).toBe(words.lengthError);
    expect(refused({ remind: -1 })).toBe(copy.fields.value.between(labels.remind, 0, leadMax));
    expect(refused({ links: [] })).toBe(copy.fields.errors.unknownField("links"));
    expect(refused("x")).toBe(copy.fields.errors.recordMustBeObject);
    expect(parseRoutinePatch({ end: "11:30" })).toEqual({ ok: true, value: { end: "11:30" } });
  });
});

describe("a Calendar change to one day of a Routine Block", () => {
  const occurrence = (day: string, part: { id: string; values: Record<string, unknown> } | null = null) => ({
    series: since,
    part,
    day,
    today: "2026-12-15",
    timeZone: "UTC",
    weekStart: "monday" as const,
  });
  const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Call Dana" }] }] };
  const links = [{ type: "contacts", id: "c1" }];

  test("notes or links alone save on a linked Routine part, keeping existing notes or links and skipping unchanged writes", () => {
    const first = occurrenceWrite(blockType, occurrence("2026-12-16"), "day", { notes });
    if (isOccurrenceRefusal(first) || first.kind !== "part") throw new Error(`planned ${JSON.stringify(first)}`);
    expect(first.values).toMatchObject({
      name: "Outreach",
      start: reminderOf({ at: "2026-12-16T09:00:00.000Z", timed: true }, "never"),
      end: "2026-12-16T10:00:00.000Z",
      notes,
      links: [],
      series: "r",
      seriesDay: "2026-12-16",
      skipped: false,
      routine: true,
    });
    const part = { id: "p", values: first.values };
    expect(occurrenceWrite(blockType, occurrence("2026-12-16", part), "day", { notes })).toEqual({ kind: "none" });
    const second = occurrenceWrite(blockType, occurrence("2026-12-16", part), "day", { links });
    if (isOccurrenceRefusal(second) || second.kind !== "part") throw new Error(`planned ${JSON.stringify(second)}`);
    expect(second.values).toMatchObject({ notes, links, series: "r", seriesDay: "2026-12-16", skipped: false, routine: true });
  });

  test("clearing the last note or link drops the day's own part", () => {
    const part = { id: "p", values: { ...since.values, notes, links: [], series: "r", seriesDay: "2026-12-16", skipped: false, routine: true } };
    expect(occurrenceWrite(blockType, occurrence("2026-12-16", part), "day", { notes: null })).toEqual({ kind: "clear", values: { notes: null, notesCleared: false } });
    expect(occurrenceWrite(blockType, occurrence("2026-12-16", { ...part, values: { ...part.values, links } }), "day", { notes: null })).toMatchObject({ kind: "part" });
    expect(occurrenceWrite(blockType, occurrence("2026-12-16"), "day", { notes: null })).toEqual({ kind: "none" });
  });

  test("with a note in the Planner: an emptied day is kept as emptied, links alone copy no note, and the Planner's text typed back is no own note", () => {
    const shared = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Every week" }] }] };
    const noted = { ...since, values: { ...since.values, notes: shared } };
    const write = (edits: EntityValues, part: Record<string, unknown> | null = null) =>
      occurrenceWrite(blockType, { ...occurrence("2026-12-16", part && { id: "p", values: part }), series: noted }, "day", edits);
    const partOf = (edits: EntityValues, part: Record<string, unknown> | null = null) => {
      const planned = write(edits, part);
      if (isOccurrenceRefusal(planned) || planned.kind !== "part") throw new Error(`planned ${JSON.stringify(planned)}`);
      return planned.values;
    };
    const emptied = partOf({ notes: null });
    expect(emptied).toMatchObject({ notes: null, notesCleared: true });
    expect(routineDayNotes(emptied, noted.values)).toBeNull();
    const linked = partOf({ links });
    expect(linked).toMatchObject({ notes: null, notesCleared: false, links });
    expect(routineDayNotes(linked, noted.values)).toEqual(shared);
    expect(write({ notes: shared })).toEqual({ kind: "none" });
    expect(write({ notes: shared }, emptied)).toMatchObject({ kind: "clear" });
    expect(partOf({ notes: shared }, partOf({ notes }, linked))).toMatchObject({ notes: null, notesCleared: false, links });
    expect(write({ name: "Calls" }, emptied)).toMatchObject({ kind: "detach", own: { notes: null, notesCleared: false } });
    expect(write({ name: "Calls" })).toMatchObject({ kind: "detach", own: { notes: shared }, skip: { notes: null, notesCleared: false } });
  });

  test("with name, color or time edits, detaches into a one-time Block carrying existing notes and links and clearing them on the skipped row", () => {
    const existing = {
      id: "p",
      values: {
        name: "Outreach",
        color: null,
        start: reminderOf({ at: "2026-12-16T09:00:00.000Z", timed: true }, "never"),
        end: "2026-12-16T10:00:00.000Z",
        notes,
        links,
        series: "r",
        seriesDay: "2026-12-16",
        skipped: false,
        routine: true,
      },
    };
    const write = occurrenceWrite(blockType, occurrence("2026-12-16", existing), "day", { start: reminderOf({ at: "2026-12-16T11:00:00.000Z", timed: true }, "never") });
    if (isOccurrenceRefusal(write) || write.kind !== "detach") throw new Error(`planned ${JSON.stringify(write)}`);
    expect(write.skip).toMatchObject({ series: "r", seriesDay: "2026-12-16", skipped: true, routine: false, notes: null, links: [] });
    expect(write.own).toMatchObject({
      name: "Outreach",
      start: reminderOf({ at: "2026-12-16T11:00:00.000Z", timed: true }, "never"),
      end: "2026-12-16T12:00:00.000Z",
      notes,
      links,
      series: null,
      seriesDay: null,
      skipped: false,
      routine: false,
    });
  });

  test("Remind belongs to every day: refused for one day, kept by a day that leaves the Routine, never stored on a linked day", () => {
    const reminded = { ...occurrence("2026-12-16"), series: { ...since, values: { ...since.values, remind: 15 } } };
    expect(occurrenceWrite(blockType, reminded, "day", { remind: 30 })).toEqual({ status: 400, message: copy.server.occurrences.wholeError(copy.records.blocks.remind) });
    expect(occurrenceWrite(blockType, reminded, "day", { notes })).toMatchObject({ kind: "part", values: { remind: null } });
    expect(occurrenceWrite(blockType, reminded, "day", { name: "Calls" })).toMatchObject({ kind: "detach", own: { remind: 15 }, skip: { remind: null } });
  });

  test("with edits that change nothing, writes nothing", () => {
    const start: Reminder = reminderOf({ at: "2026-12-16T09:00:00.000Z", timed: true }, "never");
    expect(occurrenceWrite(blockType, occurrence("2026-12-16"), "day", { name: "Outreach", start })).toEqual({ kind: "none" });
  });

  test("a delete deletes that day alone and clears notes and links", () => {
    expect(occurrenceWrite(blockType, occurrence("2026-12-16"), "day", null)).toMatchObject({
      kind: "part",
      values: { series: "r", seriesDay: "2026-12-16", skipped: true, routine: false, notes: null, links: [] },
    });
  });

  test("routinePartSync updates kept days and detaches dropped weekdays", () => {
    expect(routinePartSync(outreach, { ...outreach, name: "Calls" }, "2026-12-16", "UTC")).toEqual({ name: "Calls", color: null });
    expect(routinePartSync(outreach, { ...outreach, start: "11:00", end: "12:00" }, "2026-12-16", "UTC")).toEqual({
      start: reminderOf({ at: "2026-12-16T11:00:00.000Z", timed: true }, "never"),
      end: "2026-12-16T12:00:00.000Z",
    });
    expect(routinePartSync(outreach, { ...outreach, days: [1, 2, 4, 5] }, "2026-12-16", "UTC")).toBe("detach");
    expect(routinePartSync(outreach, { ...outreach, days: [1, 3, 5] }, "2026-12-16", "UTC")).toBeNull();
    expect(hasRoutineOwn({ notes: null, links: [] })).toBe(false);
    expect(hasRoutineOwn({ notes, links: [] })).toBe(true);
    expect(hasRoutineOwn({ notes: null, links })).toBe(true);
  });

  test("this and following, or all days, are refused", () => {
    for (const scope of ["after", "all"] as const) {
      expect(occurrenceWrite(blockType, occurrence("2026-12-16"), scope, { name: "Calls" })).toEqual({ status: 400, message: copy.server.occurrences.routineError });
      expect(occurrenceWrite(blockType, occurrence("2026-12-16"), scope, null)).toEqual({ status: 400, message: copy.server.occurrences.routineError });
    }
  });
});
