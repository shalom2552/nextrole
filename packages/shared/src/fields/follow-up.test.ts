import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import type { FieldOfKind } from "../entity-types.js";
import { tooLong } from "../parse.js";
import { fieldTextLimits, parseFieldValue } from "./values.js";

const label = copy.terms.followUp.title.one;
const field: FieldOfKind<"followUp"> = { key: "followUp", label, kind: "followUp" };
const parse = (input: unknown) => parseFieldValue(field, input);
const noteLabel = copy.fields.followUp.noteLabel(label);

test("a day alone is an instant with no time and no note", () => {
  expect(parse({ at: "2026-11-26T05:00:00.000Z", timed: false, note: null })).toEqual({
    ok: true,
    value: { at: "2026-11-26T05:00:00.000Z", timed: false, note: null },
  });
  expect(parse({ at: "2026-11-26T05:00:00.000Z" })).toEqual({ ok: true, value: { at: "2026-11-26T05:00:00.000Z", timed: false, note: null } });
});

test("a timed one keeps its instant, read in any offset", () => {
  expect(parse({ at: "2026-11-26T15:30:00+01:00", timed: true, note: null })).toEqual({
    ok: true,
    value: { at: "2026-11-26T14:30:00.000Z", timed: true, note: null },
  });
});

test("a note is trimmed, and a blank one is no note", () => {
  expect(parse({ at: "2026-11-26T05:00:00.000Z", timed: false, note: "  Ask about the take-home " })).toMatchObject({
    value: { note: "Ask about the take-home" },
  });
  expect(parse({ at: "2026-11-26T05:00:00.000Z", timed: false, note: "   " })).toMatchObject({ value: { note: null } });
});

test("nothing, or a date left empty with nothing else, is no follow-up", () => {
  for (const input of [null, undefined, {}, { at: null, timed: false, note: null }, { at: null, note: " " }]) {
    expect(parse(input)).toEqual({ ok: true, value: null });
  }
});

test("a note or a time with no date is refused, each in its own words", () => {
  expect(parse({ at: null, timed: false, note: "Ask about the take-home" })).toEqual({ ok: false, message: copy.fields.followUp.noteNeedsDate(label) });
  expect(parse({ note: "Ask" })).toEqual({ ok: false, message: copy.fields.followUp.noteNeedsDate(label) });
  expect(parse({ at: null, timed: true })).toEqual({ ok: false, message: copy.fields.followUp.timeNeedsDate(label) });
});

test.each([
  ["a bare date string", "2026-11-26"],
  ["a list", ["2026-11-26T05:00:00.000Z"]],
  ["a stray key", { at: "2026-11-26T05:00:00.000Z", timed: false, note: null, done: true }],
])("a follow-up refuses %s", (_case, input) => {
  expect(parse(input)).toEqual({ ok: false, message: copy.fields.followUp.shape(label) });
});

test("its date must be a date and time, its time flag on or off, and its note short text", () => {
  expect(parse({ at: "2026-11-26", timed: false })).toEqual({ ok: false, message: copy.fields.value.dateTime(label) });
  expect(parse({ at: "soon", timed: false })).toEqual({ ok: false, message: copy.fields.value.dateTime(label) });
  expect(parse({ at: "2026-11-26T05:00:00.000Z", timed: "yes" })).toEqual({ ok: false, message: copy.fields.followUp.timedOnOff(label) });
  expect(parse({ at: "2026-11-26T05:00:00.000Z", note: 3 })).toEqual({ ok: false, message: copy.fields.value.mustBeText(noteLabel) });
  expect(parse({ at: "2026-11-26T05:00:00.000Z", note: "x".repeat(fieldTextLimits.text + 1) })).toEqual({
    ok: false,
    message: tooLong(noteLabel, fieldTextLimits.text),
  });
});
