import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import type { FieldOfKind } from "../entity-types.js";
import { repeats } from "../fixed-lists.js";
import { holdsDayTime } from "./day-time.js";
import { readReminder, reminderOf, repeatedAs, rescheduled } from "./reminder.js";
import { parseFieldValue } from "./values.js";

const label = copy.records.notes.reminder;
const field: FieldOfKind<"reminder"> = { key: "reminder", label, kind: "reminder" };
const parse = (input: unknown) => parseFieldValue(field, input);
const at = "2026-11-26T05:00:00.000Z";
const once = { at, timed: false, repeat: "never", days: [], anchor: null };
const words = copy.fields.reminder;

test("Follow-Up and Reminder fields hold a day and time; other kinds do not", () => {
  expect(holdsDayTime(field)).toBe(true);
  expect(holdsDayTime({ key: "followUp", label, kind: "followUp" })).toBe(true);
  expect(holdsDayTime({ key: "applied", label, kind: "date" })).toBe(false);
  expect(holdsDayTime({ key: "title", label, kind: "text" })).toBe(false);
});

test("a day alone is a one-time Reminder with no time", () => {
  expect(parse({ at, timed: false })).toEqual({ ok: true, value: once });
  expect(parse({ at })).toEqual({ ok: true, value: once });
});

test("a timed one keeps its instant, read in any offset", () => {
  expect(parse({ at: "2026-11-26T15:30:00+01:00", timed: true })).toEqual({ ok: true, value: { ...once, at: "2026-11-26T14:30:00.000Z", timed: true } });
});

test("days are kept only on Weekly, sorted and once each; empty means the date's own weekday", () => {
  expect(parse({ at, repeat: "weekly", days: [5, 1, 3] })).toEqual({ ok: true, value: { ...once, repeat: "weekly", days: [1, 3, 5] } });
  expect(parse({ at, repeat: "weekly" })).toEqual({ ok: true, value: { ...once, repeat: "weekly" } });
  for (const repeat of ["never", "daily", "monthly"]) expect(parse({ at, repeat, days: [1, 3] })).toEqual({ ok: true, value: { ...once, repeat } });
});

test("the kept day of the month is kept only on Monthly", () => {
  expect(parse({ at, repeat: "monthly", anchor: 31 })).toEqual({ ok: true, value: { ...once, repeat: "monthly", anchor: 31 } });
  for (const repeat of ["never", "daily", "weekly"]) expect(parse({ at, repeat, anchor: 31 })).toEqual({ ok: true, value: { ...once, repeat } });
});

test("nothing, or a date left empty with nothing else, is no value", () => {
  for (const input of [null, undefined, {}, { at: null, timed: false }, { at: null, repeat: "never", days: [], anchor: null }]) expect(parse(input)).toEqual({ ok: true, value: null });
});

test("a time, a repeat or days with no date are refused", () => {
  expect(parse({ at: null, timed: true })).toEqual({ ok: false, message: copy.fields.dayTime.timeNeedsDate(label) });
  expect(parse({ at: null, repeat: "daily" })).toEqual({ ok: false, message: words.needsDate(label) });
  expect(parse({ at: null, repeat: "never", days: [1] })).toEqual({ ok: false, message: words.needsDate(label) });
});

test("a repeat outside the list, a bad day or a bad day of the month is refused by name", () => {
  expect(parse({ at, repeat: "yearly" })).toEqual({
    ok: false,
    message: copy.fields.value.fixedChoice(
      words.repeatLabel(label),
      repeats.values.map((entry) => entry.label),
    ),
  });
  expect(parse({ at, repeat: "weekly", days: [7] })).toEqual({ ok: false, message: copy.fields.value.weekdayList(words.daysLabel(label)) });
  expect(parse({ at, repeat: "weekly", days: "1" })).toEqual({ ok: false, message: copy.fields.value.weekdayList(words.daysLabel(label)) });
  expect(parse({ at, repeat: "weekly", days: [1, 1] })).toEqual({ ok: false, message: copy.fields.value.weekdayTwice(words.daysLabel(label)) });
  expect(parse({ at, repeat: "monthly", anchor: 32 })).toEqual({ ok: false, message: copy.fields.value.between(words.anchorLabel(label), 1, 31) });
  expect(parse({ at, repeat: "monthly", anchor: 1.5 })).toEqual({ ok: false, message: copy.fields.value.between(words.anchorLabel(label), 1, 31) });
});

test.each([
  ["a bare date string", "2026-11-26"],
  ["a list", [at]],
  ["a note", { at, timed: false, note: "Ask" }],
])("refuses %s", (_case, input) => {
  expect(parse(input)).toEqual({ ok: false, message: words.shape(label) });
});

test("its date must be a date and time, and its time flag on or off", () => {
  expect(parse({ at: "2026-11-26", timed: false })).toEqual({ ok: false, message: copy.fields.value.dateTime(label) });
  expect(parse({ at: "soon" })).toEqual({ ok: false, message: copy.fields.value.dateTime(label) });
  expect(parse({ at, timed: "yes" })).toEqual({ ok: false, message: copy.fields.dayTime.timedOnOff(label) });
});

test("reads a stored value, and anything else as none", () => {
  expect(readReminder({ at, timed: true, repeat: "weekly", days: [3, 1], anchor: 4 })).toEqual({ at, timed: true, repeat: "weekly", days: [1, 3], anchor: null });
  expect(readReminder({ at })).toEqual(once);
  for (const value of [null, "2026-11-26", { timed: true }]) expect(readReminder(value)).toBeNull();
});

test("a new time on the same day keeps the kept day of the month; a new day, or none kept before, drops it", () => {
  const monthly = reminderOf({ at: "2027-02-28T07:00:00.000Z", timed: true }, "monthly", { anchor: 31 });
  const later = { at: "2027-02-28T15:30:00.000Z", timed: true };
  expect(rescheduled(monthly, later, true)).toEqual({ ...later, repeat: "monthly", days: [], anchor: 31 });
  expect(rescheduled(monthly, { at: "2027-02-27T07:00:00.000Z", timed: true }, false)).toEqual({ at: "2027-02-27T07:00:00.000Z", timed: true, repeat: "monthly", days: [], anchor: null });
  expect(rescheduled(null, later, false)).toEqual({ ...later, repeat: "never", days: [], anchor: null });
});

test("a new day keeps the repeat and its chosen days", () => {
  const weekly = reminderOf({ at, timed: false }, "weekly", { days: [1, 3] });
  expect(rescheduled(weekly, { at: "2026-11-27T05:00:00.000Z", timed: false }, false)).toEqual({ ...weekly, at: "2026-11-27T05:00:00.000Z" });
});

test("a new day past the end day keeps the repeat and drops the end", () => {
  const weekly = reminderOf({ at: "2026-01-05T09:00:00.000Z", timed: true }, "weekly", { days: [1], until: "2026-01-10" });
  const later = { at: "2026-01-20T09:00:00.000Z", timed: true };
  expect(rescheduled(weekly, later, false)).toEqual(reminderOf(later, "weekly", { days: [1] }));
  expect(rescheduled(weekly, { at: "2026-01-06T09:00:00.000Z", timed: true }, false)).toEqual({ ...weekly, at: "2026-01-06T09:00:00.000Z" });
});

test("a new Repeat drops the kept day of the month and, leaving Weekly, the chosen days", () => {
  const monthly = reminderOf({ at, timed: false }, "monthly", { anchor: 31 });
  expect(repeatedAs(monthly, "weekly")).toEqual({ ...once, repeat: "weekly" });
  expect(repeatedAs(monthly, "monthly")).toEqual(monthly);
  const weekly = reminderOf({ at, timed: false }, "weekly", { days: [1, 3] });
  expect(repeatedAs(weekly, "daily")).toEqual({ ...once, repeat: "daily" });
  expect(repeatedAs(weekly, "weekly", [2])).toEqual({ ...weekly, days: [2] });
});

test("an end day is kept only on a repeat, and must be a day on or after the date", () => {
  expect(parse({ at, repeat: "daily", until: "2026-12-31" })).toEqual({ ok: true, value: { ...once, repeat: "daily", until: "2026-12-31" } });
  expect(parse({ at, repeat: "daily", until: "2026-11-26" })).toEqual({ ok: true, value: { ...once, repeat: "daily", until: "2026-11-26" } });
  expect(parse({ at, repeat: "daily", until: null })).toEqual({ ok: true, value: { ...once, repeat: "daily" } });
  expect(parse({ at, repeat: "daily", until: "2026-11-25" })).toEqual({ ok: false, message: words.untilBeforeDate(label) });
  expect(parse({ at, until: "2026-12-31" })).toEqual({ ok: false, message: words.untilNeedsRepeat(label) });
  expect(parse({ at, repeat: "daily", until: "2026-02-30" })).toEqual({ ok: false, message: copy.fields.value.date(words.untilLabel(label)) });
  expect(parse({ at: null, repeat: "never", until: "2026-12-31" })).toEqual({ ok: false, message: words.needsDate(label) });
});

test("a timed one ends on a day it may fall on in any zone", () => {
  const late = { at: "2026-11-26T06:00:00.000Z", timed: true };
  expect(parse({ ...late, repeat: "daily", until: "2026-11-25" })).toEqual({ ok: true, value: { ...late, repeat: "daily", days: [], anchor: null, until: "2026-11-25" } });
  expect(parse({ ...late, repeat: "daily", until: "2026-11-24" })).toEqual({ ok: false, message: words.untilBeforeDate(label) });
});

test("reads a stored end day only on a repeat", () => {
  expect(readReminder({ at, repeat: "weekly", until: "2026-12-31" })).toEqual({ ...once, repeat: "weekly", until: "2026-12-31" });
  expect(readReminder({ at, until: "2026-12-31" })).toEqual(once);
  expect(readReminder({ at, repeat: "daily", until: "soon" })).toEqual({ ...once, repeat: "daily" });
});

test("a new day or Repeat keeps the end day; Never ends the repeat", () => {
  const daily = reminderOf({ at, timed: false }, "daily", { until: "2026-12-31" });
  expect(rescheduled(daily, { at: "2026-11-28T00:00:00.000Z", timed: false }, false)).toEqual({ ...daily, at: "2026-11-28T00:00:00.000Z" });
  expect(repeatedAs(daily, "weekly")).toEqual({ ...daily, repeat: "weekly" });
  expect(repeatedAs(daily, "never")).toEqual(once);
});

test("every N is kept only on a repeat and above 1, and must be a whole number from 1 to 99", () => {
  expect(parse({ at, repeat: "weekly", every: 2 })).toEqual({ ok: true, value: { ...once, repeat: "weekly", every: 2 } });
  expect(parse({ at, repeat: "daily", every: 99 })).toEqual({ ok: true, value: { ...once, repeat: "daily", every: 99 } });
  expect(parse({ at, repeat: "daily", every: 1 })).toEqual({ ok: true, value: { ...once, repeat: "daily" } });
  expect(parse({ at, every: 3 })).toEqual({ ok: true, value: once });
  for (const every of [0, 100, 1.5, "2"]) expect(parse({ at, repeat: "daily", every })).toEqual({ ok: false, message: copy.fields.value.between(words.everyLabel(label), 1, 99) });
  expect(parse({ at: null, every: 2 })).toEqual({ ok: false, message: words.needsDate(label) });
});

test("reads a stored every N only on a repeat, and a new day or Repeat keeps it", () => {
  expect(readReminder({ at, repeat: "monthly", every: 2 })).toEqual({ ...once, repeat: "monthly", every: 2 });
  expect(readReminder({ at, every: 2 })).toEqual(once);
  expect(readReminder({ at, repeat: "daily", every: 0 })).toEqual({ ...once, repeat: "daily" });
  const daily = reminderOf({ at, timed: false }, "daily", { every: 3 });
  expect(rescheduled(daily, { at: "2026-11-28T00:00:00.000Z", timed: false }, false)).toEqual({ ...daily, at: "2026-11-28T00:00:00.000Z" });
  expect(repeatedAs(daily, "weekly")).toEqual({ ...daily, repeat: "weekly" });
  expect(repeatedAs(daily, "never")).toEqual(once);
});
