import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { type Settings, settingDefinitions } from "../settings/settings.js";
import { type DerivedNotification, deriveNotifications, type NotificationState, notificationList, notificationOpens, notificationWhen, notificationWords } from "./derive.js";
import { repeatWords } from "../fields/repeat-words.js";
import type { NotificationFacts, OpenReminder } from "./facts.js";

const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])) as Settings;

const cv = "0192f0a0-0000-7000-8000-000000000301";
const rent = "0192f0a0-0000-7000-8000-000000000302";
const later = "0192f0a0-0000-7000-8000-000000000303";

const now = "2026-11-23T12:00:00.000Z";

const facts = (reminders: OpenReminder[]): NotificationFacts => ({ waiting: { subjects: [], messages: {}, next: null }, planned: [], reminders, blocks: [] });

const reminder = (id: string, at: string, timed = true, title = "Update CV"): OpenReminder => ({ type: "notes", id, title, at, timed, repeat: "never", days: [], anchor: null });

const task = (id: string, at: string, title = "Send the portfolio"): OpenReminder => ({ ...reminder(id, at, true, title), type: "tasks" });

const derive = (given: OpenReminder[], settings: Partial<Settings> = {}, at = now) =>
  deriveNotifications(facts(given), { now: new Date(at), zone: "UTC", settings: { ...defaults, notifyDigest: false, ...settings } });

const shown = (given: OpenReminder[], settings: Partial<Settings> = {}) => derive(given, settings).derived.filter((found) => found.kind === "reminderDue");

describe("a Note's reminder", () => {
  test("shows once its date arrives, keyed by the Note, caused by its date, opening the Note", () => {
    const [notification] = shown([reminder(cv, "2026-11-23T09:00:00.000Z")]);
    expect(notification).toMatchObject({
      kind: "reminderDue",
      key: `reminderDue:${cv}`,
      cause: "2026-11-23T09:00:00.000Z",
      at: "2026-11-23T09:00:00.000Z",
      record: { type: "notes", id: cv },
    });
    expect(notificationOpens(notification as DerivedNotification)).toEqual({ to: `/notes/${cv}` });
  });

  test("carries the title, whether it is timed and its repeat, so Done can move a repeating one from the inbox", () => {
    const [notification] = shown([{ ...reminder(cv, "2026-11-23T09:00:00.000Z"), repeat: "weekly" }]);
    expect(notification?.facts).toEqual({ title: "Update CV", timed: true, repeat: "weekly", days: [], anchor: null });
  });

  test("shows at its exact time, and not a moment before; the soonest ahead is when the list changes next", () => {
    expect(shown([reminder(cv, now)])).toHaveLength(1);
    const ahead = derive([reminder(cv, "2026-11-23T12:00:00.001Z"), reminder(later, "2026-11-30T00:00:00.000Z")]);
    expect(ahead.derived).toEqual([]);
    expect(ahead.next).toBe("2026-11-23T12:00:00.001Z");
  });

  test("names the Note and words how overdue it is", () => {
    const due = copy.app.notifications.followUpDue;
    const [today, overdue] = shown([reminder(cv, "2026-11-23T09:00:00.000Z"), reminder(rent, "2026-11-20T00:00:00.000Z", false, "Pay rent")]) as DerivedNotification[];
    expect(notificationWords(today as DerivedNotification, { today: "2026-11-23" })).toEqual({
      title: "Update CV",
      detail: due.dueToday,
      kind: copy.terms.reminder.title.one,
      dismissed: copy.app.notifications.dismissed,
    });
    expect(notificationWords(overdue as DerivedNotification, { today: "2026-11-23" })?.detail).toBe(due.overdue(3));
  });

  test("a repeating one says it repeats after how due it is, as its card does", () => {
    const [weekly] = shown([{ ...reminder(cv, "2026-11-23T09:00:00.000Z"), repeat: "weekly" }]) as DerivedNotification[];
    const detail = notificationWords(weekly as DerivedNotification, { today: "2026-11-23" })?.detail;
    expect(detail).toBe([copy.app.notifications.followUpDue.dueToday, copy.records.notes.rule.every(1, copy.records.notes.rule.units.weekly)].join(copy.common.separator));
  });

  test("a weekly one on chosen days names them, through the words the card uses", () => {
    const [weekly] = shown([{ ...reminder(cv, "2026-11-23T09:00:00.000Z"), repeat: "weekly", days: [1, 3] }]) as DerivedNotification[];
    const detail = notificationWords(weekly as DerivedNotification, { today: "2026-11-23" })?.detail;
    expect(detail).toBe([copy.app.notifications.followUpDue.dueToday, repeatWords({ repeat: "weekly", days: [1, 3], anchor: null })].join(copy.common.separator));
  });

  test("a day with no time reads as a day, a timed one as its time", () => {
    const [timed, dayOnly] = shown([reminder(cv, "2026-11-23T09:00:00.000Z"), reminder(rent, "2026-11-22T00:00:00.000Z", false)]) as DerivedNotification[];
    expect(notificationWhen(dayOnly as DerivedNotification, { today: "2026-11-23" })).toBe(copy.common.when.yesterday);
    expect(notificationWhen(timed as DerivedNotification, { today: "2026-11-23" })).not.toBe(copy.common.when.today);
  });

  test("comes back after a dismiss once its date moves, as a repeat does", () => {
    const first = shown([reminder(cv, "2026-11-22T09:00:00.000Z")]);
    const dismissed: NotificationState[] = first.map(({ key, cause }) => ({ key, cause, read: true, dismissed: true }));
    const again = derive([reminder(cv, "2026-11-22T09:00:00.000Z")]);
    expect(notificationList(again.derived, again.next, dismissed).notifications).toEqual([]);
    const moved = derive([reminder(cv, "2026-11-23T09:00:00.000Z")]);
    expect(notificationList(moved.derived, moved.next, dismissed).notifications.map((found) => found.key)).toEqual([`reminderDue:${cv}`]);
  });

  test("is left out while its switch is off", () => {
    expect(shown([reminder(cv, "2026-11-23T09:00:00.000Z")], { notifyReminderDue: false })).toEqual([]);
  });

  test("is counted in the digest", () => {
    const { derived } = derive([reminder(cv, "2026-11-23T09:00:00.000Z"), reminder(rent, "2026-11-20T00:00:00.000Z", false)], { notifyDigest: true, digestTime: "08:00" });
    const digest = derived.find((found) => found.kind === "digest") as DerivedNotification;
    expect(digest.facts).toEqual({ counts: { reminderDue: 2 } });
    expect(notificationWords(digest, { today: "2026-11-23" })?.detail).toBe(copy.app.notifications.digest.counts.reminderDue(2));
    expect(copy.app.notifications.digest.counts.reminderDue(1)).toBe("1 reminder or task");
    expect(copy.app.notifications.digest.counts.reminderDue(2)).toBe("2 reminders and tasks");
  });
});

describe("a Task with a time", () => {
  test("rings at its time through the same kind, opening the Task and named a Task", () => {
    const [notification] = shown([task(cv, "2026-11-23T09:00:00.000Z")]) as DerivedNotification[];
    expect(notification).toMatchObject({ kind: "reminderDue", key: `reminderDue:${cv}`, cause: "2026-11-23T09:00:00.000Z", record: { type: "tasks", id: cv } });
    expect(notificationOpens(notification as DerivedNotification)).toEqual({ to: `/tasks/${cv}` });
    expect(notificationWords(notification as DerivedNotification, { today: "2026-11-23" })).toMatchObject({ title: "Send the portfolio", kind: copy.terms.task.title.one });
  });

  test("ahead of its time sets when the list changes next", () => {
    expect(derive([task(cv, "2026-11-23T15:00:00.000Z")])).toEqual({ derived: [], next: "2026-11-23T15:00:00.000Z" });
  });

  test("counts in the digest as a Note's Reminder does", () => {
    const settings = { notifyDigest: true, digestTime: "08:00" };
    const digest = derive([task(cv, "2026-11-23T09:00:00.000Z"), reminder(rent, "2026-11-20T00:00:00.000Z", false)], settings).derived.find((found) => found.kind === "digest");
    expect(digest?.facts).toEqual({ counts: { reminderDue: 2 } });
  });
});
