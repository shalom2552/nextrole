import { blockValues, reminderOf } from "@nextrole/shared";
import { expect, test } from "vitest";
import { editValues, hasScopedEdits, pendingEdits, scopesFor, wholeEdits } from "./block-draft";

const weekdays = reminderOf({ at: "2026-12-10T09:00:00.000Z", timed: true }, "weekly", { days: [1, 2, 3, 4, 5] });
const saved = {
  name: "Outreach",
  color: null,
  times: { start: "2026-12-10T11:00:00.000Z", end: "2026-12-10T12:00:00.000Z" },
  rule: { ...weekdays, at: "2026-12-10T11:00:00.000Z" },
  ruleTimes: { start: "2026-12-10T09:00:00.000Z", end: "2026-12-10T10:00:00.000Z" },
  links: [],
  notes: null,
  remind: null,
};
const later = { start: "2026-12-10T14:00:00.000Z", end: "2026-12-10T15:30:00.000Z" };

test("a coming day offers This Block, This and Following and All; a past day This Block and All", () => {
  expect(scopesFor("2026-12-10", "2026-12-09")).toEqual(["day", "after", "all"]);
  expect(scopesFor("2026-12-09", "2026-12-09")).toEqual(["day", "after", "all"]);
  expect(scopesFor("2026-12-08", "2026-12-09")).toEqual(["day", "all"]);
});

test("a change to the repeat rule never offers This Block: a lone day cannot repeat", () => {
  const rule = reminderOf(saved.rule, "daily");
  expect(scopesFor("2026-12-10", "2026-12-09", { rule })).toEqual(["after", "all"]);
  expect(scopesFor("2026-12-08", "2026-12-09", { rule })).toEqual(["all"]);
  expect(scopesFor("2026-12-10", "2026-12-09", { name: "Calls" })).toEqual(["day", "after", "all"]);
});

test("Remind is a whole-series edit: it asks no scope, and turning it off counts as a change", () => {
  expect(pendingEdits(saved, { remind: 0 })).toEqual({ remind: 0 });
  expect(pendingEdits(saved, { remind: null })).toEqual({});
  expect(pendingEdits({ ...saved, remind: 15 }, { remind: null })).toEqual({ remind: null });
  expect(hasScopedEdits({ remind: 15 })).toBe(false);
  expect(wholeEdits({ remind: 15, name: "Calls" })).toEqual({ remind: 15 });
});

test("a draft keeps only what differs from the saved Block: a name typed back, the same color or the same times are no change", () => {
  expect(pendingEdits(saved, {})).toEqual({});
  expect(pendingEdits(saved, { name: " Outreach ", color: null, times: { ...saved.times }, rule: { ...saved.rule } })).toEqual({});
  expect(pendingEdits(saved, { name: "  Calls ", color: "teal", times: later })).toEqual({ name: "Calls", color: "teal", times: later });
  expect(pendingEdits(saved, { name: "   " })).toEqual({});
});

test("repeat, weekdays, every and ends each count as a change to the rule", () => {
  const changes = [
    reminderOf(saved.rule, "daily"),
    reminderOf(saved.rule, "weekly", { ...saved.rule, days: [1, 3] }),
    reminderOf(saved.rule, "weekly", { ...saved.rule, every: 2 }),
    reminderOf(saved.rule, "weekly", { ...saved.rule, until: "2026-12-31" }),
    reminderOf(saved.rule, "never"),
  ];
  for (const rule of changes) expect(pendingEdits(saved, { rule })).toEqual({ rule });
});

test("This Block sends the day's own times with no repeat; the other answers keep the series' rule", () => {
  const edits = pendingEdits(saved, { name: "Calls", times: later });
  expect(editValues(saved, edits, "day")).toEqual({ name: "Calls", ...blockValues(later) });
  expect(editValues(saved, edits, "after")).toEqual({ name: "Calls", ...blockValues(later, saved.rule) });
  expect(editValues(saved, edits, "all")).toEqual({ name: "Calls", ...blockValues(later, saved.rule) });
  expect(editValues(saved, pendingEdits(saved, { color: "teal" }), "all")).toEqual({ color: "teal" });
});

test("a new rule with no new times starts at the series' own time on that day, not the day's changed time", () => {
  const rule = reminderOf(saved.rule, "daily");
  expect(editValues(saved, { rule }, "after")).toEqual(blockValues(saved.ruleTimes, rule));
  expect(editValues(saved, { rule, times: later }, "all")).toEqual(blockValues(later, rule));
});

test("notes and links count as whole-series draft edits: empty docs match null, and This Block omits them", () => {
  const note = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Agenda" }] }] };
  const link = { type: "contacts" as const, id: "00000000-0000-4000-8000-000000000001" };
  expect(pendingEdits(saved, { notes: { type: "doc", content: [{ type: "paragraph" }] }, links: [] })).toEqual({});
  const wholeOnly = pendingEdits(saved, { notes: note, links: [link] });
  expect(wholeOnly).toEqual({ notes: note, links: [link] });
  expect(hasScopedEdits(wholeOnly)).toBe(false);
  expect(wholeEdits(wholeOnly)).toEqual({ notes: note, links: [link] });
  const both = pendingEdits(saved, { name: "Calls", notes: note, links: [link] });
  expect(hasScopedEdits(both)).toBe(true);
  expect(editValues(saved, both, "day")).toEqual({ name: "Calls" });
  expect(editValues(saved, both, "after")).toEqual({ name: "Calls", notes: note, links: [link] });
  expect(editValues(saved, both, "all")).toEqual({ name: "Calls", notes: note, links: [link] });
});
