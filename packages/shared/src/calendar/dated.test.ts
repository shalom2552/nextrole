import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { applicationType } from "../entities/applications.js";
import { blockType, blockValues } from "../entities/blocks.js";
import { contactType } from "../entities/contacts.js";
import { interactionType } from "../entities/interactions.js";
import { noteType } from "../entities/notes.js";
import { organizationType } from "../entities/organizations.js";
import { defineEntityType, type EntityType } from "../entity-types.js";
import { type CustomFieldDefinition, resolveEntityType, switchesOff } from "../fields/custom-fields.js";
import type { Repeat } from "../fixed-lists.js";
import { reminderOf } from "../fields/reminder.js";
import { taskType } from "../entities/tasks.js";
import type { EntitySlug } from "../registry.js";
import {
  cutPerDay,
  datedBounds,
  datedDays,
  carriedOver,
  datedDueOrder,
  datedFieldsOf,
  datedGroupOf,
  datedGroups,
  datedItemsOf,
  datedQuery,
  type DatedRange,
  monthPerDay,
  overdueItemsOf,
  overdueMax,
  type UnnamedDatedItem,
  withParts,
} from "./dated.js";

const week: DatedRange = { from: "2026-12-07", to: "2026-12-13", timeZone: "UTC", weekStart: "monday" };

const plain = (type: EntityType) => resolveEntityType(type, []);

const shiftType = defineEntityType({
  slug: "desk-shifts",
  labels: { title: { one: "Shift", many: "Shifts" }, sentence: { one: "shift", many: "shifts" } },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "closes", label: "Closes", kind: "date", role: "due" },
    { key: "opens", label: "Opens", kind: "date" },
  ],
  searchable: ["name"],
  recordPage: { facts: [] },
  capabilities: { taggable: false, linkable: false, inNav: false, savedViews: false },
});

const slotType = defineEntityType({
  slug: "desk-slots",
  labels: { title: { one: "Slot", many: "Slots" }, sentence: { one: "slot", many: "slots" } },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "starts", label: "Starts", kind: "reminder", role: "start" },
    { key: "ends", label: "Ends", kind: "date", time: true, role: "end" },
  ],
  searchable: ["name"],
  recordPage: { facts: [] },
  capabilities: { taggable: false, linkable: false, inNav: false, savedViews: false },
});

const dateField = (id: string, label: string, showOnCalendar: boolean, time = false, entityType: EntitySlug = "applications"): CustomFieldDefinition => ({
  id,
  entityType,
  label,
  position: 0,
  ...switchesOff,
  showOnCalendar,
  kind: "date",
  time,
});

const textField: CustomFieldDefinition = { id: "posting", entityType: "applications", label: "Posting", position: 1, ...switchesOff, showOnCalendar: true, kind: "url" };

const applications = resolveEntityType(applicationType, [dateField("deadline", "Deadline", true), dateField("opened", "Opened", false), textField]);

const dayOnly = (at: string, more: object = {}) => ({ at, timed: false, ...more });
const timed = (at: string, more: object = {}) => ({ at, timed: true, ...more });

describe("datedFieldsOf", () => {
  test("is every stored field with a start or due role, and every custom date shown on the Calendar", () => {
    expect(datedFieldsOf(applications).dates.map((field) => field.key)).toEqual(["followUp", "deadline"]);
    expect(datedFieldsOf(plain(interactionType)).dates.map((field) => field.key)).toEqual(["occurredAt"]);
    expect(datedFieldsOf(plain(noteType)).dates.map((field) => field.key)).toEqual(["reminder"]);
    expect(datedFieldsOf(plain(organizationType)).dates).toEqual([]);
  });

  test("leaves out an end, which only times its start", () => {
    expect(datedFieldsOf(plain(slotType)).dates.map((field) => field.key)).toEqual(["starts"]);
  });
});

describe("datedItemsOf", () => {
  test("a made-up type with a due date answers it with no other change", () => {
    const shifts = plain(shiftType);
    expect(datedItemsOf(datedFieldsOf(shifts), { id: "s1", values: { name: "Late", closes: "2026-12-09", opens: "2026-12-08" } }, week)).toEqual([
      { type: "desk-shifts", id: "s1", field: "closes", day: "2026-12-09", at: null, end: null, color: null },
    ]);
  });

  test("a Follow-Up answers its day, with its time only when it has one", () => {
    const type = plain(applicationType);
    expect(datedItemsOf(datedFieldsOf(type), { id: "a", values: { followUp: timed("2026-12-08T14:30:00.000Z", { note: null }) } }, week)).toEqual([
      { type: "applications", id: "a", field: "followUp", day: "2026-12-08", at: "2026-12-08T14:30:00.000Z", end: null, color: null },
    ]);
    expect(datedItemsOf(datedFieldsOf(type), { id: "b", values: { followUp: dayOnly("2026-12-10T00:00:00.000Z", { note: "Call" }) } }, week)).toEqual([
      { type: "applications", id: "b", field: "followUp", day: "2026-12-10", at: null, end: null, color: null },
    ]);
  });

  test("a repeating Reminder answers each of its dates in the range, a done one-time one its one date", () => {
    const notes = plain(noteType);
    const daily = datedItemsOf(datedFieldsOf(notes), { id: "n", values: { reminder: timed("2026-11-01T09:00:00.000Z", { repeat: "daily", days: [], anchor: null }) } }, week);
    expect(daily.map((item) => item.at)).toEqual([7, 8, 9, 10, 11, 12, 13].map((day) => `2026-12-${String(day).padStart(2, "0")}T09:00:00.000Z`));

    const weekly = datedItemsOf(datedFieldsOf(notes), { id: "w", values: { reminder: dayOnly("2026-11-02T00:00:00.000Z", { repeat: "weekly", days: [1, 4], anchor: null }) } }, week);
    expect(weekly.map(({ day, at }) => [day, at])).toEqual([
      ["2026-12-07", null],
      ["2026-12-10", null],
    ]);

    const done = datedItemsOf(datedFieldsOf(notes), { id: "d", values: { reminder: timed("2026-12-11T08:15:30.000Z", { repeat: "never", days: [], anchor: null }), state: "done" } }, week);
    expect(done.map(({ day, at }) => [day, at])).toEqual([["2026-12-11", "2026-12-11T08:15:30.000Z"]]);
  });

  test("a start with an end answers one item carrying the end, moved along with each date of a repeating start", () => {
    const slots = plain(slotType);
    const once = datedItemsOf(
      datedFieldsOf(slots),
      { id: "o", values: { starts: timed("2026-12-08T09:00:00.000Z", { repeat: "never", days: [], anchor: null }), ends: "2026-12-08T10:30:00.000Z" } },
      week,
    );
    expect(once).toEqual([{ type: "desk-slots", id: "o", field: "starts", day: "2026-12-08", at: "2026-12-08T09:00:00.000Z", end: "2026-12-08T10:30:00.000Z", color: null }]);

    const daily = datedItemsOf(
      datedFieldsOf(slots),
      { id: "r", values: { starts: timed("2026-12-01T09:00:00.000Z", { repeat: "daily", days: [], anchor: null }), ends: "2026-12-01T10:30:00.000Z" } },
      { ...week, to: "2026-12-09" },
    );
    expect(daily.map(({ at, end }) => [at, end])).toEqual([
      ["2026-12-07T09:00:00.000Z", "2026-12-07T10:30:00.000Z"],
      ["2026-12-08T09:00:00.000Z", "2026-12-08T10:30:00.000Z"],
      ["2026-12-09T09:00:00.000Z", "2026-12-09T10:30:00.000Z"],
    ]);

    const open = datedItemsOf(datedFieldsOf(slots), { id: "x", values: { starts: timed("2026-12-08T09:00:00.000Z", { repeat: "never" }), ends: null } }, week);
    expect(open.map((item) => item.end)).toEqual([null]);
  });

  test("a custom date answers only when shown on the Calendar, timed or not", () => {
    const values = { deadline: "2026-12-12", opened: "2026-12-08" };
    expect(datedItemsOf(datedFieldsOf(applications), { id: "a", values }, week)).toEqual([{ type: "applications", id: "a", field: "deadline", day: "2026-12-12", at: null, end: null, color: null }]);

    const timedDeadline = resolveEntityType(applicationType, [dateField("deadline", "Deadline", true, true)]);
    expect(datedItemsOf(datedFieldsOf(timedDeadline), { id: "a", values: { deadline: "2026-12-12T17:00:00.000Z" } }, week)).toEqual([
      { type: "applications", id: "a", field: "deadline", day: "2026-12-12", at: "2026-12-12T17:00:00.000Z", end: null, color: null },
    ]);
  });

  test("values outside the range, or that cannot be read, answer nothing", () => {
    const outside = { followUp: timed("2026-12-06T23:59:00.000Z"), deadline: "2026-12-14" };
    expect(datedItemsOf(datedFieldsOf(applications), { id: "a", values: outside }, week)).toEqual([]);
    const after = { reminder: timed("2026-12-14T00:00:00.000Z", { repeat: "daily", days: [], anchor: null }) };
    expect(datedItemsOf(datedFieldsOf(plain(noteType)), { id: "n", values: after }, week)).toEqual([]);

    for (const followUp of [null, "2026-12-08", { at: "soon", timed: true }, { at: 5 }, 7]) {
      expect(datedItemsOf(datedFieldsOf(applications), { id: "a", values: { followUp, deadline: "2026-02-30" } }, week)).toEqual([]);
    }
    expect(datedItemsOf(datedFieldsOf(applications), { id: "a", values: { deadline: ["2026-12-08"] } }, week)).toEqual([]);
    expect(datedItemsOf(datedFieldsOf(plain(noteType)), { id: "n", values: { reminder: { at: "later", timed: true, repeat: "daily" } } }, week)).toEqual([]);
  });

  test("a value left in the other shape by an undo still answers on its day", () => {
    const timedDeadline = resolveEntityType(applicationType, [dateField("deadline", "Deadline", true, true)]);
    expect(datedItemsOf(datedFieldsOf(timedDeadline), { id: "a", values: { deadline: "2026-12-09" } }, week)).toEqual([
      { type: "applications", id: "a", field: "deadline", day: "2026-12-09", at: null, end: null, color: null },
    ]);
    expect(datedItemsOf(datedFieldsOf(applications), { id: "a", values: { deadline: "2026-12-09T10:00:00.000Z" } }, week)).toEqual([
      { type: "applications", id: "a", field: "deadline", day: "2026-12-09", at: "2026-12-09T10:00:00.000Z", end: null, color: null },
    ]);
  });

  test("the same instant lands on the day it is in the asked zone", () => {
    const values = { occurredAt: "2026-12-09T20:00:00.000Z" };
    const range = { from: "2026-12-07", to: "2026-12-13", weekStart: "monday" } as const;
    const dayIn = (timeZone: string) => datedItemsOf(datedFieldsOf(plain(interactionType)), { id: "i", values }, { ...range, timeZone }).map((item) => item.day);

    expect(dayIn("Pacific/Auckland")).toEqual(["2026-12-10"]);
    expect(dayIn("America/Los_Angeles")).toEqual(["2026-12-09"]);
    expect(datedItemsOf(datedFieldsOf(plain(interactionType)), { id: "i", values }, { from: "2026-12-10", to: "2026-12-10", timeZone: "America/Los_Angeles", weekStart: "monday" })).toEqual([]);
  });

  test("a Block answers its start, end and color, and a Note its color, from each type's built-in Colors option", () => {
    const times = { start: "2026-12-08T09:00:00.000Z", end: "2026-12-08T10:00:00.000Z" };
    expect(datedItemsOf(datedFieldsOf(plain(blockType)), { id: "b", values: { name: "Outreach", ...blockValues(times), color: "teal" } }, week)).toEqual([
      { type: "blocks", id: "b", field: "start", day: "2026-12-08", at: times.start, end: times.end, color: "teal" },
    ]);
    expect(datedItemsOf(datedFieldsOf(plain(blockType)), { id: "c", values: { name: "Calls", ...blockValues(times), color: null } }, week)[0]?.color).toBeNull();
    expect(datedItemsOf(datedFieldsOf(plain(noteType)), { id: "n", values: { reminder: timed(times.start), color: "amber" } }, week)[0]?.color).toBe("amber");
  });

  test("a Block that starts before the range and ends inside it answers on the range's first day, and one ending at its start answers nothing", () => {
    const blocks = datedFieldsOf(plain(blockType));
    const overnight = { start: "2026-12-06T21:00:00.000Z", end: "2026-12-07T01:30:00.000Z" };
    expect(datedItemsOf(blocks, { id: "b", values: { name: "Late", ...blockValues(overnight) } }, week)).toEqual([
      { type: "blocks", id: "b", field: "start", day: "2026-12-07", at: overnight.start, end: overnight.end, color: null },
    ]);
    expect(datedItemsOf(blocks, { id: "b", values: { name: "Late", ...blockValues(overnight) } }, { ...week, timeZone: "Asia/Jerusalem" }).map((item) => item.day)).toEqual(["2026-12-07"]);

    const endsAtStart = { start: "2026-12-06T21:00:00.000Z", end: "2026-12-07T00:00:00.000Z" };
    expect(datedItemsOf(blocks, { id: "c", values: { name: "Done", ...blockValues(endsAtStart) } }, week)).toEqual([]);
    const crossesOut = { start: "2026-12-13T23:00:00.000Z", end: "2026-12-14T01:00:00.000Z" };
    expect(datedItemsOf(blocks, { id: "d", values: { name: "Out", ...blockValues(crossesOut) } }, week).map((item) => item.day)).toEqual(["2026-12-13"]);
  });

  test("a day-only Reminder repeats on local midnight across a DST change", () => {
    const reminder = dayOnly("2026-10-30T04:00:00.000Z", { repeat: "daily", days: [], anchor: null });
    const items = datedItemsOf(datedFieldsOf(plain(noteType)), { id: "n", values: { reminder } }, { from: "2026-10-31", to: "2026-11-02", timeZone: "America/New_York", weekStart: "monday" });
    expect(items.map(({ day, at }) => [day, at])).toEqual([
      ["2026-10-31", null],
      ["2026-11-01", null],
      ["2026-11-02", null],
    ]);
  });
});

describe("a series and its parts", () => {
  const blocks = datedFieldsOf(plain(blockType));
  const weekdays = [1, 2, 3, 4, 5];
  const rule = (repeat: Repeat, days: number[] = [], until: string | null = null) => reminderOf({ at: "", timed: true }, repeat, { days, until });
  const series = (id: string, start: string, end: string, repeat = rule("weekly", weekdays)) => ({
    id,
    values: { name: id, ...blockValues({ start, end }, repeat), color: null, series: null, seriesDay: null, skipped: false },
  });
  const part = (id: string, of: string, seriesDay: string, start: string, end: string, skipped = false) => ({
    id,
    values: { name: id, ...blockValues({ start, end }), color: null, series: of, seriesDay, skipped },
  });
  const outreach = series("s", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z");
  const drawn = (records: { id: string; values: Record<string, unknown> }[], range: DatedRange = week) =>
    withParts(
      blocks,
      records,
      records.flatMap((record) => datedItemsOf(blocks, record, range)),
    )
      .map((item) => [item.day, item.at?.slice(11, 16), item.id, item.occurrence, item.series].filter(Boolean).join(" "))
      .toSorted();

  test("reads the type's series fields", () => {
    expect(blocks.series).toEqual({ link: "series", day: "seriesDay", skipped: "skipped" });
    expect(blocks.reads.map((field) => field.key)).toEqual(["start", "end", "color", "series", "seriesDay", "skipped"]);
    expect(datedFieldsOf(plain(noteType)).series).toBeUndefined();
  });

  test("a weekday series draws Monday to Friday, each piece naming its own day", () => {
    expect(datedItemsOf(blocks, outreach, week)[0]).toEqual({
      type: "blocks",
      id: "s",
      field: "start",
      day: "2026-12-07",
      at: "2026-12-07T09:00:00.000Z",
      end: "2026-12-07T10:00:00.000Z",
      color: null,
      occurrence: "2026-12-07",
    });
    expect(drawn([outreach])).toEqual([
      "2026-12-07 09:00 s 2026-12-07",
      "2026-12-08 09:00 s 2026-12-08",
      "2026-12-09 09:00 s 2026-12-09",
      "2026-12-10 09:00 s 2026-12-10",
      "2026-12-11 09:00 s 2026-12-11",
    ]);
  });

  test("a series begun ten years ago draws only the range's days", () => {
    expect(drawn([series("old", "2016-12-05T09:00:00.000Z", "2016-12-05T10:00:00.000Z")]).map((line) => line.slice(0, 10))).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
  });

  test("a one-time Block and a repeating Note name no occurrence", () => {
    expect(
      datedItemsOf(
        blocks,
        { id: "b", values: { name: "Once", ...blockValues({ start: "2026-12-08T09:00:00.000Z", end: "2026-12-08T10:00:00.000Z" }), series: null, seriesDay: null, skipped: false } },
        week,
      )[0],
    ).not.toHaveProperty("occurrence");
    const daily = datedItemsOf(datedFieldsOf(plain(noteType)), { id: "n", values: { reminder: timed("2026-11-01T09:00:00.000Z", { repeat: "daily", days: [], anchor: null }) } }, week);
    expect(daily.some((item) => "occurrence" in item || "series" in item)).toBe(false);
  });

  test("a part moving Tuesday to 11:00 hides Tuesday's series piece and draws in its place, naming its series and day", () => {
    const moved = part("p", "s", "2026-12-08", "2026-12-08T11:00:00.000Z", "2026-12-08T12:00:00.000Z");
    expect(datedItemsOf(blocks, moved, week)).toEqual([
      { type: "blocks", id: "p", field: "start", day: "2026-12-08", at: "2026-12-08T11:00:00.000Z", end: "2026-12-08T12:00:00.000Z", color: null, occurrence: "2026-12-08", series: "s" },
    ]);
    expect(drawn([outreach, moved])).toEqual([
      "2026-12-07 09:00 s 2026-12-07",
      "2026-12-08 11:00 p 2026-12-08 s",
      "2026-12-09 09:00 s 2026-12-09",
      "2026-12-10 09:00 s 2026-12-10",
      "2026-12-11 09:00 s 2026-12-11",
    ]);
  });

  test("a part moved into another week still hides its own day, and draws where it went", () => {
    const moved = part("p", "s", "2026-12-08", "2026-12-15T11:00:00.000Z", "2026-12-15T12:00:00.000Z");
    expect(drawn([outreach, moved])).toEqual(["2026-12-07 09:00 s 2026-12-07", "2026-12-09 09:00 s 2026-12-09", "2026-12-10 09:00 s 2026-12-10", "2026-12-11 09:00 s 2026-12-11"]);
    expect(drawn([outreach, moved], { ...week, from: "2026-12-15", to: "2026-12-15" })).toEqual(["2026-12-15 09:00 s 2026-12-15", "2026-12-15 11:00 p 2026-12-08 s"]);
  });

  test("a skipped part draws nothing and hides its day", () => {
    const skipped = part("x", "s", "2026-12-09", "2026-12-09T09:00:00.000Z", "2026-12-09T10:00:00.000Z", true);
    expect(datedItemsOf(blocks, skipped, week)).toEqual([]);
    expect(drawn([outreach, skipped]).map((line) => line.slice(0, 10))).toEqual(["2026-12-07", "2026-12-08", "2026-12-10", "2026-12-11"]);
  });

  test("a part hides only its own series' day", () => {
    const other = part("p", "elsewhere", "2026-12-08", "2026-12-08T11:00:00.000Z", "2026-12-08T12:00:00.000Z");
    expect(drawn([outreach, other]).filter((line) => line.startsWith("2026-12-08"))).toEqual(["2026-12-08 09:00 s 2026-12-08", "2026-12-08 11:00 p 2026-12-08 elsewhere"]);
  });

  test("a series stops after its end day", () => {
    const ended = series("e", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z", rule("weekly", weekdays, "2026-12-09"));
    expect(drawn([ended]).map((line) => line.slice(0, 10))).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
  });

  test("a series piece over midnight draws on the next day too, naming the day it began, also when the series ended that day", () => {
    const late = series("l", "2026-11-01T23:00:00.000Z", "2026-11-02T00:30:00.000Z", rule("daily"));
    const day = { ...week, from: "2026-12-09", to: "2026-12-09" };
    expect(datedItemsOf(blocks, late, day)).toEqual([
      { type: "blocks", id: "l", field: "start", day: "2026-12-09", at: "2026-12-08T23:00:00.000Z", end: "2026-12-09T00:30:00.000Z", color: null, occurrence: "2026-12-08" },
      { type: "blocks", id: "l", field: "start", day: "2026-12-09", at: "2026-12-09T23:00:00.000Z", end: "2026-12-10T00:30:00.000Z", color: null, occurrence: "2026-12-09" },
    ]);
    const ended = series("l", "2026-11-01T23:00:00.000Z", "2026-11-02T00:30:00.000Z", rule("daily", [], "2026-12-08"));
    expect(drawn([ended], day)).toEqual(["2026-12-09 23:00 l 2026-12-08"]);
    const daytime = series("d", "2026-11-01T09:00:00.000Z", "2026-11-01T10:00:00.000Z", rule("daily"));
    expect(drawn([daytime], day)).toEqual(["2026-12-09 09:00 d 2026-12-09"]);
  });
});

describe("a Task's day and the done mark", () => {
  const tasks = datedFieldsOf(plain(taskType));
  const notes = datedFieldsOf(plain(noteType));
  const today = "2026-12-09";
  const task = (id: string, day: object, state = "open") => ({ id, values: { title: id, day: { repeat: "never", days: [], anchor: null, ...day }, state } });

  test("reads the Task's state for its done rule", () => {
    expect(tasks.reads.map((field) => field.key)).toEqual(["day", "state"]);
    expect(notes.reads.map((field) => field.key)).toEqual(["reminder", "color", "state"]);
  });

  test("a Task is drawn all day, keeping its time when it has one", () => {
    expect(datedItemsOf(tasks, task("t", timed("2026-12-10T15:00:00.000Z")), week, today)).toEqual([
      { type: "tasks", id: "t", field: "day", day: "2026-12-10", at: "2026-12-10T15:00:00.000Z", end: null, color: null, allDay: true },
    ]);
    expect(datedItemsOf(tasks, task("u", dayOnly("2026-12-11T00:00:00.000Z")), week, today)).toEqual([
      { type: "tasks", id: "u", field: "day", day: "2026-12-11", at: null, end: null, color: null, allDay: true },
    ]);
  });

  test("a ticked Task and a done Reminder carry the done mark; open ones do not", () => {
    expect(datedItemsOf(tasks, task("t", dayOnly("2026-12-08T00:00:00.000Z"), "done"), week, today)[0]).toMatchObject({ day: "2026-12-08", done: true });
    expect(datedItemsOf(tasks, task("t", dayOnly("2026-12-10T00:00:00.000Z")), week, today)[0]?.done).toBeUndefined();
    expect(datedItemsOf(notes, { id: "n", values: { reminder: timed("2026-12-08T09:00:00.000Z", { repeat: "never" }), state: "done" } }, week, today)[0]?.done).toBe(true);
    expect(datedItemsOf(notes, { id: "n", values: { reminder: timed("2026-12-08T09:00:00.000Z", { repeat: "never" }), state: "open" } }, week, today)[0]?.done).toBeUndefined();
  });

  test("a done repeating Task or Reminder draws its one day, done, and no later dates", () => {
    const finished = { repeat: "daily", days: [], anchor: null, until: "2026-12-10" };
    const lastDay = datedItemsOf(tasks, task("t", { ...dayOnly("2026-12-10T00:00:00.000Z"), ...finished }, "done"), week, today);
    expect(lastDay.map((item) => [item.day, item.done, item.ahead])).toEqual([["2026-12-10", true, undefined]]);
    const early = datedItemsOf(tasks, task("t", { ...dayOnly("2026-12-11T00:00:00.000Z"), ...finished, until: "2026-12-13" }, "done"), week, today);
    expect(early.map((item) => [item.day, item.done, item.ahead])).toEqual([["2026-12-11", true, undefined]]);
    expect(overdueItemsOf(tasks, task("t", { ...dayOnly("2026-12-01T00:00:00.000Z"), ...finished }, "done"), week, today)).toEqual([]);
    const reminder = datedItemsOf(notes, { id: "r", values: { reminder: timed("2026-12-10T09:00:00.000Z", finished), state: "done" } }, week, today);
    expect(reminder.map((item) => [item.day, item.done, item.ahead])).toEqual([["2026-12-10", true, undefined]]);
  });

  test("an open Task before today is drawn on its own day, red, only when the range does not hold today", () => {
    const pastWeek = { ...week, from: "2026-11-30", to: "2026-12-06" };
    expect(datedItemsOf(tasks, task("t", dayOnly("2026-12-02T00:00:00.000Z")), pastWeek, today)).toEqual([
      { type: "tasks", id: "t", field: "day", day: "2026-12-02", at: null, end: null, color: null, allDay: true, overdue: "2026-12-02" },
    ]);
    expect(overdueItemsOf(tasks, task("t", dayOnly("2026-12-02T00:00:00.000Z")), pastWeek, today)).toEqual([]);
    expect(datedItemsOf(tasks, task("t", dayOnly("2026-12-02T00:00:00.000Z"), "done"), pastWeek, today)[0]).not.toHaveProperty("overdue");
    expect(carriedOver({ day: "2026-12-02", overdue: "2026-12-02" })).toBe(false);
    expect(carriedOver({ day: today, overdue: "2026-12-02" })).toBe(true);
  });

  test("an open Task before today is not drawn on its own day when the range holds today; a ticked one stays there", () => {
    expect(datedItemsOf(tasks, task("t", dayOnly("2026-12-08T00:00:00.000Z")), week, today)).toEqual([]);
    expect(datedItemsOf(tasks, task("t", timed("2026-12-09T08:00:00.000Z")), week, today).map((item) => item.day)).toEqual(["2026-12-09"]);
    expect(datedItemsOf(tasks, task("t", dayOnly("2026-12-08T00:00:00.000Z"), "done"), week, today).map((item) => item.day)).toEqual(["2026-12-08"]);
    expect(datedItemsOf(notes, { id: "n", values: { reminder: dayOnly("2026-12-08T00:00:00.000Z", { repeat: "never" }), state: "open" } }, week, today).map((item) => item.day)).toEqual([
      "2026-12-08",
    ]);
  });

  test("an open Task before today is drawn on today, naming its own day, only when the range holds today", () => {
    expect(overdueItemsOf(tasks, task("t", timed("2026-11-20T15:00:00.000Z")), week, today)).toEqual([
      { type: "tasks", id: "t", field: "day", day: today, at: "2026-11-20T15:00:00.000Z", end: null, color: null, allDay: true, overdue: "2026-11-20" },
    ]);
    expect(overdueItemsOf(tasks, task("u", dayOnly("2026-12-08T00:00:00.000Z")), week, today)).toEqual([
      { type: "tasks", id: "u", field: "day", day: today, at: null, end: null, color: null, allDay: true, overdue: "2026-12-08" },
    ]);
    expect(overdueItemsOf(tasks, task("u", dayOnly("2026-12-08T00:00:00.000Z")), { ...week, from: "2026-12-10" }, today)).toEqual([]);
    expect(overdueItemsOf(tasks, task("d", dayOnly("2026-12-08T00:00:00.000Z"), "done"), week, today)).toEqual([]);
    expect(overdueItemsOf(tasks, task("n", dayOnly("2026-12-09T00:00:00.000Z")), week, today)).toEqual([]);
    expect(overdueItemsOf(notes, { id: "n", values: { reminder: dayOnly("2026-12-08T00:00:00.000Z", { repeat: "never" }), state: "open" } }, week, today)).toEqual([]);
  });

  test("a timed Task is overdue by the asked zone's day", () => {
    const late = task("t", timed("2026-12-09T01:00:00.000Z"));
    expect(overdueItemsOf(tasks, late, { ...week, timeZone: "America/Los_Angeles" }, today)[0]?.overdue).toBe("2026-12-08");
    expect(overdueItemsOf(tasks, late, week, today)).toEqual([]);
  });

  test("the To Do order puts overdue items first by their own day, then no time before a time, then the time, and done items last", () => {
    const item = (id: string, at: string | null, more: Partial<UnnamedDatedItem> = {}): UnnamedDatedItem => ({
      type: "tasks",
      id,
      field: "day",
      day: today,
      at,
      end: null,
      color: null,
      allDay: true,
      ...more,
    });
    const items = [
      item("done", null, { done: true }),
      item("late", "2026-12-09T18:00:00.000Z"),
      item("plain", null),
      item("old timed", "2026-12-07T09:00:00.000Z", { overdue: "2026-12-07" }),
      item("early", "2026-12-09T08:00:00.000Z"),
      item("oldest", null, { overdue: "2026-12-01" }),
      item("old", null, { overdue: "2026-12-07" }),
    ];
    expect(items.toSorted(datedDueOrder("UTC")).map((one) => one.id)).toEqual(["oldest", "old", "old timed", "plain", "early", "late", "done"]);
    expect(overdueMax).toBe(10);
  });

  test("the To Do order breaks a tie by the one made first, as the Tasks list and Today do", () => {
    const item = (id: string, made: string): UnnamedDatedItem => ({ type: "tasks", id, field: "day", day: today, at: null, end: null, color: null, allDay: true, made });
    const items = [item("a", "2026-12-03T00:00:00.000Z"), item("b", "2026-12-01T00:00:00.000Z"), item("c", "2026-12-02T00:00:00.000Z")];
    expect(items.toSorted(datedDueOrder("UTC")).map((one) => one.id)).toEqual(["b", "c", "a"]);
  });
});

describe("a repeating Task or Reminder", () => {
  const tasks = datedFieldsOf(plain(taskType));
  const notes = datedFieldsOf(plain(noteType));
  const friday = "2026-12-11";
  const daily = (at: string, more: object = {}) => ({ id: "t", values: { title: "t", day: dayOnly(at, { repeat: "daily", days: [], anchor: null, ...more }), state: "open" } });
  const days = (items: readonly UnnamedDatedItem[]) => items.map((item) => [item.day, item.ahead === true, item.rule !== undefined, item.overdue ?? null]);
  const nextWeek = { ...week, from: "2026-12-14", to: "2026-12-20" };
  const pastWeek = { ...week, from: "2026-11-30", to: "2026-12-06" };

  test("stored three days ago in this week, it draws once on today, naming its own day and its rule, then its later dates read ahead, and no missed date", () => {
    const task = daily("2026-12-08T00:00:00.000Z");
    expect(days(datedItemsOf(tasks, task, week, friday))).toEqual([
      ["2026-12-12", true, false, null],
      ["2026-12-13", true, false, null],
    ]);
    expect(days(overdueItemsOf(tasks, task, week, friday))).toEqual([[friday, false, true, "2026-12-08"]]);
    expect(overdueItemsOf(tasks, task, week, friday)[0]?.rule).toEqual(task.values.day);
  });

  test("in a past week after its stored date it draws nothing; in the past week holding it, only that date, red", () => {
    expect(datedItemsOf(tasks, daily("2026-12-08T00:00:00.000Z"), pastWeek, friday)).toEqual([]);
    expect(overdueItemsOf(tasks, daily("2026-12-08T00:00:00.000Z"), pastWeek, friday)).toEqual([]);
    expect(days(datedItemsOf(tasks, daily("2026-12-02T00:00:00.000Z"), pastWeek, friday))).toEqual([["2026-12-02", false, true, "2026-12-02"]]);
  });

  test("stored on or after today, that date is its own and the later ones read ahead, into the next week", () => {
    const weekly = { id: "w", values: { title: "w", day: timed("2026-12-11T17:00:00.000Z", { repeat: "weekly", days: [5], anchor: null }), state: "open" } };
    expect(days(datedItemsOf(tasks, weekly, week, friday))).toEqual([[friday, false, true, null]]);
    expect(days(datedItemsOf(tasks, weekly, nextWeek, friday))).toEqual([["2026-12-18", true, false, null]]);
    expect(datedItemsOf(tasks, weekly, nextWeek, friday)[0]).toMatchObject({ at: "2026-12-18T17:00:00.000Z", allDay: true });
    expect(days(datedItemsOf(tasks, daily("2026-12-12T00:00:00.000Z", { every: 3 }), week, friday))).toEqual([["2026-12-12", false, true, null]]);
    expect(days(datedItemsOf(tasks, daily("2026-12-12T00:00:00.000Z", { every: 3 }), nextWeek, friday))).toEqual([
      ["2026-12-15", true, false, null],
      ["2026-12-18", true, false, null],
    ]);
  });

  test("its dates stop after its end day", () => {
    expect(days(datedItemsOf(tasks, daily("2026-12-11T00:00:00.000Z", { until: "2026-12-12" }), week, friday))).toEqual([
      [friday, false, true, null],
      ["2026-12-12", true, false, null],
    ]);
  });

  test("a repeating Reminder follows the same rule by its done rule: its stored date where it is, no missed dates, later ones ahead", () => {
    const reminder = { id: "n", values: { reminder: timed("2026-12-08T09:00:00.000Z", { repeat: "daily", days: [], anchor: null }), state: "open" } };
    expect(days(datedItemsOf(notes, reminder, week, friday))).toEqual([
      ["2026-12-08", false, true, null],
      ["2026-12-12", true, false, null],
      ["2026-12-13", true, false, null],
    ]);
    expect(overdueItemsOf(notes, reminder, week, friday)).toEqual([]);
  });

  test("a repeating Block, which has no done rule, draws every date as before", () => {
    const blocks = datedFieldsOf(plain(blockType));
    const series = {
      id: "b",
      values: {
        name: "Outreach",
        ...blockValues({ start: "2026-12-01T09:00:00.000Z", end: "2026-12-01T10:00:00.000Z" }, { at: "", timed: true, repeat: "daily", days: [], anchor: null }),
        series: null,
        seriesDay: null,
        skipped: false,
      },
    };
    const items = datedItemsOf(blocks, series, week, friday);
    expect(items.map((item) => item.day)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(items.some((item) => item.ahead || item.rule)).toBe(false);
  });
});

describe("datedBounds", () => {
  test("spans the range's local days, from the first one's midnight to the midnight after the last", () => {
    expect(datedBounds(week)).toEqual({ start: "2026-12-07T00:00:00.000Z", end: "2026-12-14T00:00:00.000Z" });
    expect(datedBounds({ from: "2026-11-01", to: "2026-11-01", timeZone: "America/New_York" })).toEqual({ start: "2026-11-01T04:00:00.000Z", end: "2026-11-02T05:00:00.000Z" });
    expect(datedBounds({ from: "2026-12-31", to: "2026-12-31", timeZone: "Pacific/Auckland" })).toEqual({ start: "2026-12-30T11:00:00.000Z", end: "2026-12-31T11:00:00.000Z" });
  });
});

test("items sort by day, day-only first, then by time, type, field and id, with no title needed", () => {
  const item = (day: string, at: string | null, id: string, type: EntitySlug = "notes", field = "reminder"): UnnamedDatedItem => ({ type, id, field, day, at, end: null, color: null });
  const items = [
    item("2026-12-08", "2026-12-08T09:00:00.000Z", "n2"),
    item("2026-12-08", null, "n3"),
    item("2026-12-07", "2026-12-07T18:00:00.000Z", "late"),
    item("2026-12-08", "2026-12-08T08:00:00.000Z", "zoom"),
    item("2026-12-08", null, "a1", "applications", "followUp"),
    item("2026-12-08", null, "a1", "applications", "deadline"),
    item("2026-12-08", null, "n1"),
    item("2026-12-08", "2026-12-08T09:00:00.000Z", "c1", "contacts", "followUp"),
  ];

  expect(cutPerDay(items, week).items.map((one) => `${one.type}.${one.field}.${one.id}`)).toEqual([
    "notes.reminder.late",
    "applications.deadline.a1",
    "applications.followUp.a1",
    "notes.reminder.n1",
    "notes.reminder.n3",
    "notes.reminder.zoom",
    "contacts.followUp.c1",
    "notes.reminder.n2",
  ]);
});

describe("cutPerDay", () => {
  const item = (day: string, hour: number | null, id: string): UnnamedDatedItem => ({
    type: "notes",
    id,
    field: "reminder",
    day,
    at: hour === null ? null : `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`,
    end: null,
    color: null,
  });
  const busy = [
    item("2026-12-08", 15, "Five"),
    item("2026-12-09", 9, "Only"),
    item("2026-12-08", 9, "Three"),
    item("2026-12-08", null, "One"),
    item("2026-12-08", 12, "Four"),
    item("2026-12-08", null, "Two"),
    item("2026-12-07", 8, "First"),
  ];
  const ids = (answer: { items: UnnamedDatedItem[] }) => answer.items.map((one) => `${one.day} ${one.id}`);

  test("over 7 days keeps each day's first items in order and counts the rest", () => {
    const answer = cutPerDay(busy, { from: "2026-12-07", to: "2026-12-14", timeZone: "UTC", weekStart: "monday" });

    expect(monthPerDay).toBe(3);
    expect(ids(answer)).toEqual(["2026-12-07 First", "2026-12-08 One", "2026-12-08 Two", "2026-12-08 Three", "2026-12-09 Only"]);
    expect(answer.more).toEqual({ "2026-12-08": 2 });
  });

  test("keeps the same items whatever order they come in", () => {
    const range: DatedRange = { from: "2026-11-30", to: "2027-01-10", timeZone: "UTC", weekStart: "monday" };

    expect(cutPerDay(busy.toReversed(), range)).toEqual(cutPerDay(busy, range));
  });

  test("7 days or fewer answers every item, in order, with nothing counted", () => {
    const answer = cutPerDay(busy, week);

    expect(ids(answer)).toEqual(["2026-12-07 First", "2026-12-08 One", "2026-12-08 Two", "2026-12-08 Three", "2026-12-08 Four", "2026-12-08 Five", "2026-12-09 Only"]);
    expect(answer.more).toEqual({});
  });

  test("counts a range's days with both ends in", () => {
    expect(datedDays(week)).toBe(7);
    expect(datedDays({ from: "2026-12-07", to: "2026-12-07" })).toBe(1);
    expect(datedDays({ from: "2026-03-01", to: "2026-04-11" })).toBe(42);
  });
});

test("the query names the range, the zone and the week start", () => {
  expect(datedQuery({ from: "2026-12-07", to: "2026-12-13", timeZone: "Asia/Jerusalem", weekStart: "sunday" })).toBe(
    "/api/dated?from=2026-12-07&to=2026-12-13&timeZone=Asia%2FJerusalem&weekStart=sunday",
  );
});

describe("datedGroups", () => {
  const contacts = resolveEntityType(contactType, [dateField("interview", "Deadline", true, true, "contacts"), dateField("coffee", "Coffee Chat", true, true, "contacts")]);
  const types = [applications, contacts, plain(interactionType), plain(noteType), plain(blockType), plain(organizationType)];

  test("is one group per built-in dated field, merged across types by key, and one per custom date shown on the Calendar", () => {
    expect(datedGroups(types).map(({ key, label, fields }) => [key, label, fields.map((field) => `${field.type}.${field.field}`)])).toEqual([
      ["followUp", copy.terms.followUp.title.many, ["applications.followUp", "contacts.followUp"]],
      ["deadline", copy.calendar.ofType(copy.terms.application.title.one, "Deadline"), ["applications.deadline"]],
      ["coffee", "Coffee Chat", ["contacts.coffee"]],
      ["interview", copy.calendar.ofType(copy.terms.contact.title.one, "Deadline"), ["contacts.interview"]],
      ["occurredAt", copy.terms.interaction.title.many, ["interactions.occurredAt"]],
      ["reminder", copy.terms.reminder.title.many, ["notes.reminder"]],
      ["start", copy.terms.block.title.many, ["blocks.start"]],
    ]);
  });

  test("a built-in dated field with no Calendar noun is named by its label", () => {
    expect(datedGroups([plain(shiftType)]).map(({ key, label }) => [key, label])).toEqual([["closes", "Closes"]]);
  });

  test("finds an item's group by its type and field", () => {
    const groups = datedGroups(types);
    expect(datedGroupOf({ type: "contacts", field: "followUp" }, groups)?.key).toBe("followUp");
    expect(datedGroupOf({ type: "blocks", field: "start" }, groups)?.key).toBe("start");
    expect(datedGroupOf({ type: "organizations", field: "followUp" }, groups)).toBeUndefined();
  });
});
