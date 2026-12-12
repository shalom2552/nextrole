import { blockValues, reminderOf } from "@nextrole/shared";
import { expect, test } from "vitest";
import { editValues, pendingEdits, scopesFor } from "./block-draft";

const weekdays = reminderOf({ at: "2026-12-10T09:00:00.000Z", timed: true }, "weekly", { days: [1, 2, 3, 4, 5] });
const notes = (text: string) => ({ type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const saved = {
  name: "Outreach",
  color: null,
  application: "a1",
  contact: null,
  notes: notes("Warm intros first"),
  times: { start: "2026-12-10T11:00:00.000Z", end: "2026-12-10T12:00:00.000Z" },
  rule: { ...weekdays, at: "2026-12-10T11:00:00.000Z" },
  ruleTimes: { start: "2026-12-10T09:00:00.000Z", end: "2026-12-10T10:00:00.000Z" },
};
const later = { start: "2026-12-10T14:00:00.000Z", end: "2026-12-10T15:30:00.000Z" };

test("a coming day offers This Block, This and Following and All; a past day This Block and All", () => {
  expect(scopesFor("2026-12-10", "2026-12-09")).toEqual(["day", "after", "all"]);
  expect(scopesFor("2026-12-09", "2026-12-09")).toEqual(["day", "after", "all"]);
  expect(scopesFor("2026-12-08", "2026-12-09")).toEqual(["day", "all"]);
});

test("a change to the repeat rule or the notes never offers This Block: a lone day cannot repeat or hold notes of its own", () => {
  const rule = reminderOf(saved.rule, "daily");
  expect(scopesFor("2026-12-10", "2026-12-09", { rule })).toEqual(["after", "all"]);
  expect(scopesFor("2026-12-08", "2026-12-09", { rule })).toEqual(["all"]);
  expect(scopesFor("2026-12-10", "2026-12-09", { name: "Calls", notes: notes("New") })).toEqual(["after", "all"]);
  expect(scopesFor("2026-12-10", "2026-12-09", { application: null, contact: "c1" })).toEqual(["day", "after", "all"]);
});

test("a draft keeps only what differs from the saved Block: a name typed back, the same color or the same times are no change", () => {
  expect(pendingEdits(saved, {})).toEqual({});
  expect(pendingEdits(saved, { name: " Outreach ", color: null, times: { ...saved.times }, rule: { ...saved.rule } })).toEqual({});
  expect(pendingEdits(saved, { name: "  Calls ", color: "teal", times: later })).toEqual({ name: "Calls", color: "teal", times: later });
  expect(pendingEdits(saved, { name: "   " })).toEqual({});
  expect(pendingEdits(saved, { application: "a1", contact: null, notes: notes("Warm intros first") })).toEqual({});
  expect(pendingEdits(saved, { application: null, contact: "c1", notes: notes("Shortlist first") })).toEqual({ application: null, contact: "c1", notes: notes("Shortlist first") });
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
  expect(editValues(saved, pendingEdits(saved, { contact: "c1", notes: null }), "all")).toEqual({ contact: "c1", notes: null });
});

test("a new rule with no new times starts at the series' own time on that day, not the day's changed time", () => {
  const rule = reminderOf(saved.rule, "daily");
  expect(editValues(saved, { rule }, "after")).toEqual(blockValues(saved.ruleTimes, rule));
  expect(editValues(saved, { rule, times: later }, "all")).toEqual(blockValues(later, rule));
});
