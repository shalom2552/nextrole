import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import type { FieldOfKind } from "../entity-types.js";
import { holdsDayTime, readDayTime } from "./day-time.js";
import { parseFieldValue } from "./values.js";

const label = copy.records.notes.reminder;
const field: FieldOfKind<"dayTime"> = { key: "reminder", label, kind: "dayTime" };
const parse = (input: unknown) => parseFieldValue(field, input);

test("Follow-Up and Reminder fields hold a day and time; other kinds do not", () => {
  expect(holdsDayTime(field)).toBe(true);
  expect(holdsDayTime({ key: "followUp", label, kind: "followUp" })).toBe(true);
  expect(holdsDayTime({ key: "applied", label, kind: "date" })).toBe(false);
  expect(holdsDayTime({ key: "title", label, kind: "text" })).toBe(false);
});

test("a day alone is an instant with no time", () => {
  expect(parse({ at: "2026-11-26T05:00:00.000Z", timed: false })).toEqual({ ok: true, value: { at: "2026-11-26T05:00:00.000Z", timed: false } });
  expect(parse({ at: "2026-11-26T05:00:00.000Z" })).toEqual({ ok: true, value: { at: "2026-11-26T05:00:00.000Z", timed: false } });
});

test("a timed one keeps its instant, read in any offset", () => {
  expect(parse({ at: "2026-11-26T15:30:00+01:00", timed: true })).toEqual({ ok: true, value: { at: "2026-11-26T14:30:00.000Z", timed: true } });
});

test("nothing, or a date left empty, is no value", () => {
  for (const input of [null, undefined, {}, { at: null, timed: false }]) expect(parse(input)).toEqual({ ok: true, value: null });
});

test("a time with no date is refused", () => {
  expect(parse({ at: null, timed: true })).toEqual({ ok: false, message: copy.fields.dayTime.timeNeedsDate(label) });
});

test.each([
  ["a bare date string", "2026-11-26"],
  ["a list", ["2026-11-26T05:00:00.000Z"]],
  ["a note", { at: "2026-11-26T05:00:00.000Z", timed: false, note: "Ask" }],
])("refuses %s", (_case, input) => {
  expect(parse(input)).toEqual({ ok: false, message: copy.fields.dayTime.shape(label) });
});

test("its date must be a date and time, and its time flag on or off", () => {
  expect(parse({ at: "2026-11-26", timed: false })).toEqual({ ok: false, message: copy.fields.value.dateTime(label) });
  expect(parse({ at: "soon" })).toEqual({ ok: false, message: copy.fields.value.dateTime(label) });
  expect(parse({ at: "2026-11-26T05:00:00.000Z", timed: "yes" })).toEqual({ ok: false, message: copy.fields.dayTime.timedOnOff(label) });
});

test("reads a stored value, and anything else as none", () => {
  expect(readDayTime({ at: "2026-11-26T05:00:00.000Z", timed: true })).toEqual({ at: "2026-11-26T05:00:00.000Z", timed: true });
  expect(readDayTime({ at: "2026-11-26T05:00:00.000Z" })).toEqual({ at: "2026-11-26T05:00:00.000Z", timed: false });
  for (const value of [null, "2026-11-26", { timed: true }]) expect(readDayTime(value)).toBeNull();
});
