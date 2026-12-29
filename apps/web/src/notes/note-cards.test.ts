import { copy, dayOf, emptyEntityValues, type EntityRecord, formatTime, isDoneReminder, noteType, reminderOrder, repeatWords } from "@nextrole/shared";
import { expect, test } from "vitest";
import { testRecord } from "../entities/fake-api";
import { groupNotes, reminderState, segmentNotes, whenLine } from "./note-cards";

const now = new Date(2026, 10, 29, 9, 0);
const today = dayOf(now);
const at = (day: number, hour = 0, minute = 0) => new Date(2026, 10, day, hour, minute).toISOString();
const due = copy.app.notifications.followUpDue;

const values = (reminder: { at: string; timed: boolean } | null, { repeat = "never", days = [], ...more }: Record<string, unknown> = {}) => ({
  ...emptyEntityValues(noteType),
  reminder: reminder && { ...reminder, repeat, days, anchor: null },
  state: "open",
  ...more,
});

test("a Reminder's state: whether it is due, overdue or done, nothing for one ahead or none", () => {
  const state = (reminder: { at: string; timed: boolean } | null, more?: Record<string, unknown>) => {
    const shown = values(reminder, more);
    return reminderState(shown.reminder, isDoneReminder(shown), today, now);
  };

  expect(state(null)).toBeNull();
  expect(state({ at: at(30), timed: false })).toBeNull();
  expect(state({ at: at(30, 9, 30), timed: true })).toBeNull();
  expect(state({ at: at(29), timed: false })).toEqual({ text: due.dueToday, tone: "due" });
  expect(state({ at: at(28), timed: false })).toEqual({ text: due.overdue(1), tone: "overdue" });
  expect(state({ at: at(26), timed: false }, { repeat: "daily" })).toEqual({ text: due.overdue(3), tone: "overdue" });
  expect(state({ at: at(30), timed: false }, { repeat: "weekly", days: [1, 3, 5] })).toBeNull();
  expect(state({ at: at(26), timed: false }, { state: "done" })).toEqual({ text: copy.records.notes.doneMark, tone: "done" });
});

test("a passed timed Reminder due today keeps its time in the words", () => {
  const sixish = at(29, 6, 23);
  expect(whenLine(values({ at: sixish, timed: true }), today, now)).toEqual({ tone: "due", text: due.dueTodayAt(formatTime(sixish)) });
  expect(whenLine(values({ at: at(29), timed: false }), today, now)).toEqual({ tone: "due", text: due.dueToday });
});

test("only an overdue Reminder takes the overdue tone; ahead and done keep theirs, and a repeat says so", () => {
  expect(whenLine(values({ at: at(26, 18), timed: true }), today, now)).toEqual({ tone: "overdue", text: due.overdue(3) });
  expect(whenLine(values({ at: at(30), timed: false }), today, now)?.tone).toBe("ahead");
  expect(whenLine(values({ at: at(26), timed: false }, { state: "done" }), today, now)).toEqual({ tone: "done", text: copy.records.notes.doneMark });
  expect(whenLine(values({ at: at(29), timed: false }, { repeat: "weekly" }), today, now)?.text).toBe(
    [due.dueToday, repeatWords({ repeat: "weekly", days: [], anchor: null }, "2026-11-29")].join(copy.common.separator),
  );
  expect(whenLine(values(null), today, now)).toBeNull();
});

test("a weekly Reminder on chosen days names them, through the shared repeat words", () => {
  expect(whenLine(values({ at: at(29), timed: false }, { repeat: "weekly", days: [0, 3] }), today, now)?.text).toBe(
    [due.dueToday, repeatWords({ repeat: "weekly", days: [0, 3], anchor: null })].join(copy.common.separator),
  );
});

const note = (n: number, reminder: { at: string; timed: boolean } | null, more: Record<string, unknown> = {}): EntityRecord => testRecord(n, { ...values(reminder, more), title: `Note ${n}` });

const plain = note(1, null);
const done = note(2, { at: at(20), timed: false }, { state: "done" });
const overdue = note(3, { at: at(27), timed: false });
const later = note(4, { at: at(29, 15), timed: true });
const ahead = note(5, { at: at(30), timed: false });

test("All lists the newest made first, a done Reminder in its place, so no edit moves a card", () => {
  const made = (record: EntityRecord, day: number, edited: number) => ({ ...record, createdAt: at(day), updatedAt: at(edited) });
  const first = made(plain, 1, 28);
  const second = made(overdue, 2, 3);
  const third = made(later, 3, 4);
  const doneMade = made(done, 9, 29);
  expect(segmentNotes([first, doneMade, third, second], "all").map((record) => record.id)).toEqual([doneMade.id, third.id, second.id, first.id]);
});

test("Reminders group into Overdue, Today, Upcoming and Done, leaving out empty groups", () => {
  const shown = segmentNotes([ahead, done, later, plain, overdue], "reminders");
  expect(groupNotes(shown, "reminders", today)?.map(({ group, notes }) => [group, notes.map((record) => record.id)])).toEqual([
    ["overdue", [overdue.id]],
    ["today", [later.id]],
    ["upcoming", [ahead.id]],
    ["done", [done.id]],
  ]);
  expect(groupNotes([ahead], "reminders", today)?.map(({ group }) => group)).toEqual(["upcoming"]);
});

test("All puts pinned Notes first under Pinned, the rest under Others, each newest made first; with none pinned it has no headings", () => {
  const made = (record: EntityRecord, day: number, pinned = false) => ({ ...record, createdAt: at(day), values: { ...record.values, pinned } });
  const oldPinned = made(plain, 1, true);
  const newPinned = made(overdue, 5, true);
  const oldOther = made(later, 2);
  const newOther = made(done, 9);
  const all = segmentNotes([oldOther, oldPinned, newOther, newPinned], "all");
  expect(all.map((record) => record.id)).toEqual([newPinned.id, oldPinned.id, newOther.id, oldOther.id]);
  expect(groupNotes(all, "all", today)?.map(({ group, notes }) => [group, notes.map((record) => record.id)])).toEqual([
    ["pinned", [newPinned.id, oldPinned.id]],
    ["others", [newOther.id, oldOther.id]],
  ]);
  expect(groupNotes([oldPinned], "all", today)?.map(({ group }) => group)).toEqual(["pinned"]);
  expect(groupNotes([oldOther, newOther], "all", today)).toBeNull();
});

test("Reminders ignores pins", () => {
  const pinnedAhead = { ...ahead, values: { ...ahead.values, pinned: true } };
  expect(segmentNotes([pinnedAhead, overdue], "reminders").map((record) => record.id)).toEqual([overdue.id, pinnedAhead.id]);
  expect(groupNotes([pinnedAhead], "reminders", today)?.map(({ group }) => group)).toEqual(["upcoming"]);
});

test("Reminders keeps the done ones in list order after the open ones, as the Done segment had them", () => {
  const doneAhead = note(8, { at: at(30), timed: false }, { state: "done" });
  expect(segmentNotes([doneAhead, ahead, done, overdue], "reminders").map((record) => record.id)).toEqual([overdue.id, ahead.id, doneAhead.id, done.id]);
});

test("Notes lists only the undated, pinned first under Pinned, each part newest made first", () => {
  const made = (record: EntityRecord, day: number, pinned = false) => ({ ...record, createdAt: at(day), values: { ...record.values, pinned } });
  const older = made(note(6, null), 1, true);
  const newer = made(plain, 5);
  const newest = made(note(7, null), 9);
  const shown = segmentNotes([older, newer, overdue, newest, done], "notes");
  expect(shown.map((record) => record.id)).toEqual([older.id, newest.id, newer.id]);
  expect(groupNotes(shown, "notes", today)?.map(({ group }) => group)).toEqual(["pinned", "others"]);
  expect(groupNotes([newer], "notes", today)).toBeNull();
});

test("Reminders due at the same time sort by the one made first, then id, with the shared sorter the Reminders Widget's route uses", () => {
  const same = { at: at(27), timed: false };
  const weekly = { ...testRecord(7, { ...values(same), title: "Weekly review" }), createdAt: at(1) };
  const thanks = { ...testRecord(8, { ...values(same), title: "Send thank-you" }), createdAt: at(3) };
  const twin = { ...testRecord(6, { ...values(same), title: "Another thank-you" }), createdAt: at(3) };
  expect(segmentNotes([thanks, twin, weekly], "reminders").map((record) => record.id)).toEqual([weekly.id, twin.id, thanks.id]);
  const open = [thanks, twin, weekly].map((record) => ({ id: record.id, made: record.createdAt, ...same }));
  expect(open.toSorted(reminderOrder()).map((one) => one.id)).toEqual([weekly.id, twin.id, thanks.id]);
});
