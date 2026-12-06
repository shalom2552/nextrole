import { describe, expect, test } from "vitest";
import { applicationType } from "../entities/applications.js";
import { interactionType } from "../entities/interactions.js";
import { noteType } from "../entities/notes.js";
import { organizationType } from "../entities/organizations.js";
import { defineEntityType, type EntityType } from "../entity-types.js";
import { type CustomFieldDefinition, resolveEntityType, switchesOff } from "../fields/custom-fields.js";
import { cutPerDay, type DatedItem, datedBounds, datedDays, datedFieldsOf, datedItemsOf, datedOrder, datedQuery, type DatedRange, monthPerDay } from "./dated.js";

const week: DatedRange = { from: "2026-12-07", to: "2026-12-13", timeZone: "UTC" };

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

const dateField = (id: string, label: string, showOnCalendar: boolean, time = false): CustomFieldDefinition => ({
  id,
  entityType: "applications",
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
    expect(datedFieldsOf(applications).map((field) => field.key)).toEqual(["followUp", "deadline"]);
    expect(datedFieldsOf(plain(interactionType)).map((field) => field.key)).toEqual(["occurredAt"]);
    expect(datedFieldsOf(plain(noteType)).map((field) => field.key)).toEqual(["reminder"]);
    expect(datedFieldsOf(plain(organizationType))).toEqual([]);
  });

  test("leaves out an end, which only times its start", () => {
    expect(datedFieldsOf(plain(slotType)).map((field) => field.key)).toEqual(["starts"]);
  });
});

describe("datedItemsOf", () => {
  test("a made-up type with a due date answers it with no other change", () => {
    const shifts = plain(shiftType);
    expect(datedItemsOf(shifts, { id: "s1", values: { name: "Late", closes: "2026-12-09", opens: "2026-12-08" } }, week)).toEqual([
      { type: "desk-shifts", id: "s1", field: "closes", day: "2026-12-09", at: null, end: null },
    ]);
  });

  test("a Follow-Up answers its day, with its time only when it has one", () => {
    const type = plain(applicationType);
    expect(datedItemsOf(type, { id: "a", values: { followUp: timed("2026-12-08T14:30:00.000Z", { note: null }) } }, week)).toEqual([
      { type: "applications", id: "a", field: "followUp", day: "2026-12-08", at: "2026-12-08T14:30:00.000Z", end: null },
    ]);
    expect(datedItemsOf(type, { id: "b", values: { followUp: dayOnly("2026-12-10T00:00:00.000Z", { note: "Call" }) } }, week)).toEqual([
      { type: "applications", id: "b", field: "followUp", day: "2026-12-10", at: null, end: null },
    ]);
  });

  test("a repeating Reminder answers each of its dates in the range, a done one-time one its one date", () => {
    const notes = plain(noteType);
    const daily = datedItemsOf(notes, { id: "n", values: { reminder: timed("2026-11-01T09:00:00.000Z", { repeat: "daily", days: [], anchor: null }) } }, week);
    expect(daily.map((item) => item.at)).toEqual([7, 8, 9, 10, 11, 12, 13].map((day) => `2026-12-${String(day).padStart(2, "0")}T09:00:00.000Z`));

    const weekly = datedItemsOf(notes, { id: "w", values: { reminder: dayOnly("2026-11-02T00:00:00.000Z", { repeat: "weekly", days: [1, 4], anchor: null }) } }, week);
    expect(weekly.map(({ day, at }) => [day, at])).toEqual([
      ["2026-12-07", null],
      ["2026-12-10", null],
    ]);

    const done = datedItemsOf(notes, { id: "d", values: { reminder: timed("2026-12-11T08:15:30.000Z", { repeat: "never", days: [], anchor: null }), state: "done" } }, week);
    expect(done.map(({ day, at }) => [day, at])).toEqual([["2026-12-11", "2026-12-11T08:15:30.000Z"]]);
  });

  test("a start with an end answers one item carrying the end, moved along with each date of a repeating start", () => {
    const slots = plain(slotType);
    const once = datedItemsOf(slots, { id: "o", values: { starts: timed("2026-12-08T09:00:00.000Z", { repeat: "never", days: [], anchor: null }), ends: "2026-12-08T10:30:00.000Z" } }, week);
    expect(once).toEqual([{ type: "desk-slots", id: "o", field: "starts", day: "2026-12-08", at: "2026-12-08T09:00:00.000Z", end: "2026-12-08T10:30:00.000Z" }]);

    const daily = datedItemsOf(
      slots,
      { id: "r", values: { starts: timed("2026-12-01T09:00:00.000Z", { repeat: "daily", days: [], anchor: null }), ends: "2026-12-01T10:30:00.000Z" } },
      { ...week, to: "2026-12-09" },
    );
    expect(daily.map(({ at, end }) => [at, end])).toEqual([
      ["2026-12-07T09:00:00.000Z", "2026-12-07T10:30:00.000Z"],
      ["2026-12-08T09:00:00.000Z", "2026-12-08T10:30:00.000Z"],
      ["2026-12-09T09:00:00.000Z", "2026-12-09T10:30:00.000Z"],
    ]);

    const open = datedItemsOf(slots, { id: "x", values: { starts: timed("2026-12-08T09:00:00.000Z", { repeat: "never" }), ends: null } }, week);
    expect(open.map((item) => item.end)).toEqual([null]);
  });

  test("a custom date answers only when shown on the Calendar, timed or not", () => {
    const values = { deadline: "2026-12-12", opened: "2026-12-08" };
    expect(datedItemsOf(applications, { id: "a", values }, week)).toEqual([{ type: "applications", id: "a", field: "deadline", day: "2026-12-12", at: null, end: null }]);

    const timedDeadline = resolveEntityType(applicationType, [dateField("deadline", "Deadline", true, true)]);
    expect(datedItemsOf(timedDeadline, { id: "a", values: { deadline: "2026-12-12T17:00:00.000Z" } }, week)).toEqual([
      { type: "applications", id: "a", field: "deadline", day: "2026-12-12", at: "2026-12-12T17:00:00.000Z", end: null },
    ]);
  });

  test("values outside the range, or that cannot be read, answer nothing", () => {
    const outside = { followUp: timed("2026-12-06T23:59:00.000Z"), deadline: "2026-12-14" };
    expect(datedItemsOf(applications, { id: "a", values: outside }, week)).toEqual([]);
    const after = { reminder: timed("2026-12-14T00:00:00.000Z", { repeat: "daily", days: [], anchor: null }) };
    expect(datedItemsOf(plain(noteType), { id: "n", values: after }, week)).toEqual([]);

    for (const followUp of [null, "2026-12-08", { at: "soon", timed: true }, { at: 5 }, 7]) {
      expect(datedItemsOf(applications, { id: "a", values: { followUp, deadline: "2026-02-30" } }, week)).toEqual([]);
    }
    expect(datedItemsOf(applications, { id: "a", values: { deadline: ["2026-12-08"] } }, week)).toEqual([]);
    expect(datedItemsOf(plain(noteType), { id: "n", values: { reminder: { at: "later", timed: true, repeat: "daily" } } }, week)).toEqual([]);
  });

  test("a value left in the other shape by an undo still answers on its day", () => {
    const timedDeadline = resolveEntityType(applicationType, [dateField("deadline", "Deadline", true, true)]);
    expect(datedItemsOf(timedDeadline, { id: "a", values: { deadline: "2026-12-09" } }, week)).toEqual([
      { type: "applications", id: "a", field: "deadline", day: "2026-12-09", at: null, end: null },
    ]);
    expect(datedItemsOf(applications, { id: "a", values: { deadline: "2026-12-09T10:00:00.000Z" } }, week)).toEqual([
      { type: "applications", id: "a", field: "deadline", day: "2026-12-09", at: "2026-12-09T10:00:00.000Z", end: null },
    ]);
  });

  test("the same instant lands on the day it is in the asked zone", () => {
    const values = { occurredAt: "2026-12-09T20:00:00.000Z" };
    const range = { from: "2026-12-07", to: "2026-12-13" };
    const dayIn = (timeZone: string) => datedItemsOf(plain(interactionType), { id: "i", values }, { ...range, timeZone }).map((item) => item.day);

    expect(dayIn("Pacific/Auckland")).toEqual(["2026-12-10"]);
    expect(dayIn("America/Los_Angeles")).toEqual(["2026-12-09"]);
    expect(datedItemsOf(plain(interactionType), { id: "i", values }, { from: "2026-12-10", to: "2026-12-10", timeZone: "America/Los_Angeles" })).toEqual([]);
  });

  test("a day-only Reminder repeats on local midnight across a DST change", () => {
    const reminder = dayOnly("2026-10-30T04:00:00.000Z", { repeat: "daily", days: [], anchor: null });
    const items = datedItemsOf(plain(noteType), { id: "n", values: { reminder } }, { from: "2026-10-31", to: "2026-11-02", timeZone: "America/New_York" });
    expect(items.map(({ day, at }) => [day, at])).toEqual([
      ["2026-10-31", null],
      ["2026-11-01", null],
      ["2026-11-02", null],
    ]);
  });
});

describe("datedBounds", () => {
  test("spans the range's local days, from the first one's midnight to the midnight after the last", () => {
    expect(datedBounds(week)).toEqual({ start: "2026-12-07T00:00:00.000Z", end: "2026-12-14T00:00:00.000Z" });
    expect(datedBounds({ from: "2026-11-01", to: "2026-11-01", timeZone: "America/New_York" })).toEqual({ start: "2026-11-01T04:00:00.000Z", end: "2026-11-02T05:00:00.000Z" });
    expect(datedBounds({ from: "2026-12-31", to: "2026-12-31", timeZone: "Pacific/Auckland" })).toEqual({ start: "2026-12-30T11:00:00.000Z", end: "2026-12-31T11:00:00.000Z" });
  });
});

test("items sort by day, day-only first, then by time, title and id", () => {
  const item = (day: string, at: string | null, title: string, id = title): DatedItem => ({ type: "notes", id, title, field: "reminder", day, at, end: null });
  const items = [
    item("2026-12-08", "2026-12-08T09:00:00.000Z", "Call"),
    item("2026-12-08", null, "Rent"),
    item("2026-12-07", "2026-12-07T18:00:00.000Z", "Late"),
    item("2026-12-08", "2026-12-08T08:00:00.000Z", "Zoom"),
    item("2026-12-08", null, "Bills", "b2"),
    item("2026-12-08", null, "Bills", "b1"),
    item("2026-12-08", "2026-12-08T09:00:00.000Z", "Apply"),
  ];

  expect(items.toSorted(datedOrder).map((one) => one.id)).toEqual(["Late", "b1", "b2", "Rent", "Zoom", "Apply", "Call"]);
});

describe("cutPerDay", () => {
  const item = (day: string, hour: number | null, title: string): DatedItem => ({
    type: "notes",
    id: `${day} ${title}`,
    title,
    field: "reminder",
    day,
    at: hour === null ? null : `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`,
    end: null,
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
  const titles = (answer: { items: DatedItem[] }) => answer.items.map((one) => `${one.day} ${one.title}`);

  test("over 7 days keeps each day's first items in order and counts the rest", () => {
    const answer = cutPerDay(busy, { from: "2026-12-07", to: "2026-12-14", timeZone: "UTC" });

    expect(monthPerDay).toBe(3);
    expect(titles(answer)).toEqual(["2026-12-07 First", "2026-12-08 One", "2026-12-08 Two", "2026-12-08 Three", "2026-12-09 Only"]);
    expect(answer.more).toEqual({ "2026-12-08": 2 });
  });

  test("keeps the same items whatever order they come in", () => {
    const range: DatedRange = { from: "2026-11-30", to: "2027-01-10", timeZone: "UTC" };

    expect(cutPerDay(busy.toReversed(), range)).toEqual(cutPerDay(busy, range));
  });

  test("7 days or fewer answers every item, in order, with nothing counted", () => {
    const answer = cutPerDay(busy, week);

    expect(titles(answer)).toEqual(["2026-12-07 First", "2026-12-08 One", "2026-12-08 Two", "2026-12-08 Three", "2026-12-08 Four", "2026-12-08 Five", "2026-12-09 Only"]);
    expect(answer.more).toEqual({});
  });

  test("counts a range's days with both ends in", () => {
    expect(datedDays(week)).toBe(7);
    expect(datedDays({ from: "2026-12-07", to: "2026-12-07" })).toBe(1);
    expect(datedDays({ from: "2026-03-01", to: "2026-04-11" })).toBe(42);
  });
});

test("the query names the range and the zone", () => {
  expect(datedQuery({ from: "2026-12-07", to: "2026-12-13", timeZone: "Asia/Jerusalem" })).toBe("/api/dated?from=2026-12-07&to=2026-12-13&timeZone=Asia%2FJerusalem");
});
