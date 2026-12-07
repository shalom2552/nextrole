import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { type Settings, settingDefinitions } from "../settings/settings.js";
import { formatTime } from "../copy/format.js";
import { type DerivedNotification, deriveNotifications, type NotificationState, notificationList, notificationOpens, notificationWhen, notificationWords } from "./derive.js";
import { type NotificationFacts, type WaitingSubject, waitingNotices } from "./facts.js";

const now = new Date("2026-11-23T12:00:00.000Z");
const today = "2026-11-23";
const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])) as Settings;
const context = (settings: Partial<Settings> = {}) => ({ now, zone: "UTC", settings: { ...defaults, notifyDigest: false, ...settings } });

const mia = "0192f0a0-0000-7000-8000-000000000001";
const lena = "0192f0a0-0000-7000-8000-000000000002";
const halcyon = "0192f0a0-0000-7000-8000-000000000003";
const meridian = "0192f0a0-0000-7000-8000-000000000004";
const message = "0192f0a0-0000-7000-8000-000000000101";
const sentNote = "0192f0a0-0000-7000-8000-000000000102";

const subject = (subject: Partial<WaitingSubject> & Pick<WaitingSubject, "type" | "id" | "name" | "state">): WaitingSubject => ({
  cause: { at: "2026-11-20T09:00:00.000Z", interaction: null },
  thread: null,
  followUp: null,
  ...subject,
});

const facts = (subjects: WaitingSubject[], extra: Partial<NotificationFacts["waiting"]> = {}): NotificationFacts => ({
  waiting: { subjects, messages: { [message]: "Message from Mia Schröder" }, next: null, ...extra },
  planned: [],
  reminders: [],
});

const derive = (given: NotificationFacts, settings?: Partial<Settings>) => deriveNotifications(given, context(settings));

const one = (given: NotificationFacts) => {
  const { derived } = derive(given);
  expect(derived).toHaveLength(1);
  return derived[0] as DerivedNotification;
};

describe("Follow-Up due", () => {
  const due = subject({
    type: "applications",
    id: meridian,
    name: "Meridian Insurance",
    state: "followUpDue",
    cause: { at: "2026-11-22T00:00:00.000Z", interaction: null },
    followUp: { at: "2026-11-22T00:00:00.000Z", timed: false, note: "Ask about the offer" },
  });

  test("is one per record, caused by its date, opening the record", () => {
    const notification = one(facts([due]));
    expect(notification).toMatchObject({
      kind: "followUpDue",
      key: `followUpDue:applications:${meridian}`,
      cause: "2026-11-22T00:00:00.000Z",
      at: "2026-11-22T00:00:00.000Z",
      record: { type: "applications", id: meridian },
    });
    expect(notificationOpens(notification)).toEqual({ to: `/applications/${meridian}` });
  });

  test("words the days overdue and the Follow-Up's note", () => {
    const words = notificationWords(one(facts([due])), { today });
    const { followUpDue } = copy.app.notifications;
    expect(words).toEqual({
      title: followUpDue.title("Meridian Insurance"),
      detail: `${followUpDue.overdue(1)}${copy.common.separator}Ask about the offer`,
      kind: followUpDue.kind,
      dismissed: copy.app.notifications.dismissed,
    });
    expect(notificationWords(one(facts([{ ...due, followUp: null }])), { today: "2026-11-22" })?.detail).toBe(followUpDue.dueToday);
  });
});

describe("when a Notification happened", () => {
  const dueAt = (at: string, timed: boolean) =>
    one(facts([subject({ type: "contacts", id: lena, name: "Lena Hartmann", state: "followUpDue", cause: { at, interaction: null }, followUp: { at, timed, note: null } })]));
  const { when } = copy.common;

  test("is the time for a moment today, and Today for a Follow-Up on a day with no time", () => {
    expect(notificationWhen(dueAt("2026-11-23T09:30:00.000Z", true), { today })).toBe(formatTime("2026-11-23T09:30:00.000Z"));
    expect(notificationWhen(dueAt("2026-11-23T00:00:00.000Z", false), { today })).toBe(when.today);
    const owed = one(facts([subject({ type: "contacts", id: mia, name: "Mia Schröder", state: "waitingOnMe", cause: { at: "2026-11-23T08:15:00.000Z", interaction: message } })]));
    expect(notificationWhen(owed, { today })).toBe(formatTime("2026-11-23T08:15:00.000Z"));
  });

  test("on an earlier day is the day, with no time", () => {
    expect(notificationWhen(dueAt("2026-11-22T09:30:00.000Z", true), { today })).toBe(when.yesterday);
    expect(notificationWhen(dueAt("2026-11-22T00:00:00.000Z", false), { today })).toBe(when.yesterday);
  });
});

describe("a reply owed", () => {
  const owed = (type: WaitingSubject["type"], id: string, name: string) =>
    subject({ type, id, name, state: "waitingOnMe", cause: { at: "2026-11-21T09:00:00.000Z", interaction: message } });

  test("shared by a Contact and their Application is one Notification naming the Contact and opening the Application", () => {
    const notification = one(facts([owed("contacts", mia, "Mia Schröder"), owed("applications", halcyon, "Halcyon · Engineer")]));
    expect(notification).toMatchObject({ kind: "reply", key: `reply:${message}`, cause: "2026-11-21T09:00:00.000Z", record: { type: "applications", id: halcyon } });
    expect(notificationWords(notification, { today })).toEqual({
      title: copy.app.notifications.reply.title(["Mia Schröder"]),
      detail: "Message from Mia Schröder",
      kind: copy.app.notifications.reply.kind,
      dismissed: copy.app.notifications.dismissed,
    });
  });

  test("on a Contact alone opens the Contact, and on an Application alone names it", () => {
    expect(one(facts([owed("contacts", mia, "Mia Schröder")])).record).toEqual({ type: "contacts", id: mia });
    const application = one(facts([owed("applications", halcyon, "Halcyon · Engineer")]));
    expect(application.facts).toMatchObject({ names: ["Halcyon · Engineer"] });
  });

  test("from two messages is two Notifications", () => {
    const other = { ...owed("contacts", lena, "Lena Hartmann"), cause: { at: "2026-11-22T09:00:00.000Z", interaction: sentNote } };
    expect(derive(facts([owed("contacts", mia, "Mia Schröder"), other])).derived.map((found) => found.key)).toEqual([`reply:${message}`, `reply:${sentNote}`]);
  });
});

describe("a Quiet thread", () => {
  const quiet = (type: WaitingSubject["type"], id: string, name: string, interaction: string | null) =>
    subject({ type, id, name, state: "quiet", cause: { at: "2026-11-01T09:00:00.000Z", interaction } });

  test("shared by a Contact and their Application is one Notification, dated when it went Quiet", () => {
    const notification = one(facts([quiet("contacts", mia, "Mia Schröder", sentNote), quiet("applications", halcyon, "Halcyon · Engineer", sentNote)]));
    expect(notification).toMatchObject({
      kind: "quiet",
      key: `quiet:${sentNote}`,
      cause: "2026-11-01T09:00:00.000Z",
      at: "2026-11-08T09:00:00.000Z",
      record: { type: "applications", id: halcyon },
    });
    expect(notificationWords(notification, { today })).toEqual({
      title: copy.app.notifications.quiet.title(["Mia Schröder"]),
      detail: copy.app.notifications.quiet.detail(22),
      kind: copy.app.notifications.quiet.kind,
      dismissed: copy.app.notifications.dismissed,
    });
  });

  test("from a move out of an open Stage is keyed by the Application", () => {
    expect(one(facts([quiet("applications", halcyon, "Halcyon · Engineer", null)])).key).toBe(`quiet:${halcyon}`);
  });

  test("is dated by Quiet After", () => {
    expect(deriveNotifications(facts([quiet("contacts", mia, "Mia Schröder", sentNote)]), context({ quietDays: 10 })).derived[0]?.at).toBe("2026-11-11T09:00:00.000Z");
  });
});

describe("the list", () => {
  const all = facts(
    [
      subject({ type: "contacts", id: mia, name: "Mia Schröder", state: "waitingOnMe", cause: { at: "2026-11-21T09:00:00.000Z", interaction: message } }),
      subject({ type: "contacts", id: lena, name: "Lena Hartmann", state: "quiet", cause: { at: "2026-11-01T09:00:00.000Z", interaction: sentNote } }),
      subject({ type: "applications", id: meridian, name: "Meridian", state: "followUpDue", cause: { at: "2026-11-22T00:00:00.000Z", interaction: null } }),
    ],
    { next: "2026-11-25T00:00:00.000Z" },
  );

  test("leaves out a kind whose toggle is off", () => {
    expect(derive(all, { notifyReply: false }).derived.map((found) => found.kind)).toEqual(["followUpDue", "quiet"]);
    expect(derive(all, { notifyReply: false, notifyQuiet: false, notifyFollowUpDue: false })).toEqual({ derived: [], next: null });
  });

  test("is newest first, and says when it changes next", () => {
    const { derived, next } = derive(all);
    expect(notificationList(derived, next, [])).toEqual({
      notifications: [
        expect.objectContaining({ kind: "followUpDue", read: false }),
        expect.objectContaining({ kind: "reply", read: false }),
        expect.objectContaining({ kind: "quiet", read: false }),
      ],
      total: 3,
      unread: 3,
      next: "2026-11-25T00:00:00.000Z",
    });
  });

  test("lists the newest hundred, and counts the whole list and its unread", () => {
    const many = Array.from({ length: 101 }, (_, n) =>
      subject({ type: "contacts", id: `contact-${n}`, name: `Contact ${n}`, state: "followUpDue", cause: { at: new Date(Date.UTC(2026, 10, 1, n)).toISOString(), interaction: null } }),
    );
    const { derived, next } = derive(facts(many));
    const states: NotificationState[] = [
      { key: "followUpDue:contacts:contact-0", cause: many[0]?.cause.at ?? "", read: true, dismissed: false },
      { key: "followUpDue:contacts:contact-1", cause: many[1]?.cause.at ?? "", read: false, dismissed: true },
    ];
    const capped = notificationList(derived, next, states.slice(0, 1));
    expect(capped.notifications).toHaveLength(100);
    expect(capped.notifications[0]?.key).toBe("followUpDue:contacts:contact-100");
    expect(capped.notifications.at(-1)?.key).toBe("followUpDue:contacts:contact-1");
    expect({ total: capped.total, unread: capped.unread }).toEqual({ total: 101, unread: 100 });

    const dismissed = notificationList(derived, next, states);
    expect(dismissed.notifications.at(-1)).toMatchObject({ key: "followUpDue:contacts:contact-0", read: true });
    expect({ total: dismissed.total, unread: dismissed.unread }).toEqual({ total: 100, unread: 99 });
  });

  test("reads its stored state only while the cause is the same", () => {
    const { derived, next } = derive(all);
    const states: NotificationState[] = [
      { key: `reply:${message}`, cause: "2026-11-21T09:00:00.000Z", read: true, dismissed: false },
      { key: `quiet:${sentNote}`, cause: "2026-11-01T09:00:00.000Z", read: false, dismissed: true },
      { key: `followUpDue:applications:${meridian}`, cause: "2026-11-15T00:00:00.000Z", read: true, dismissed: true },
    ];
    expect(notificationList(derived, next, states).notifications.map(({ kind, read }) => ({ kind, read }))).toEqual([
      { kind: "followUpDue", read: false },
      { kind: "reply", read: true },
    ]);
  });
});

describe("waiting notices", () => {
  const thread = (direction: "incoming" | "outgoing", occurredAt: string, kind: "message" | "call" | "meeting" = "message") => ({
    last: { id: message, occurredAt, kind, direction },
    planned: false,
  });

  test("keep only the records with a cause, with the earliest next change of any record", () => {
    const { notices, next } = waitingNotices([
      { type: "contacts", id: mia, facts: { now, quietDays: 7, followUp: null, ...thread("incoming", "2026-11-21T09:00:00.000Z") }, followUp: null, nextPlanned: null },
      { type: "contacts", id: lena, facts: { now, quietDays: 7, followUp: null, ...thread("outgoing", "2026-11-20T09:00:00.000Z") }, followUp: null, nextPlanned: null },
      { type: "contacts", id: halcyon, facts: { now, quietDays: 7, followUp: null, last: null, planned: true }, followUp: null, nextPlanned: "2026-11-24T10:00:00.000Z" },
    ]);
    expect(notices).toEqual([{ type: "contacts", id: mia, state: "waitingOnMe", cause: { at: "2026-11-21T09:00:00.000Z", interaction: message }, thread: message, followUp: null }]);
    expect(next).toBe("2026-11-24T09:59:00.000Z");
  });
  test("never ask a reply after an incoming Call or Meeting", () => {
    const { notices } = waitingNotices(
      (["call", "meeting"] as const).map((kind) => ({
        type: "contacts" as const,
        id: mia,
        facts: { now, quietDays: 7, followUp: null, ...thread("incoming", "2026-11-21T09:00:00.000Z", kind) },
        followUp: null,
        nextPlanned: null,
      })),
    );
    expect(notices).toEqual([]);
  });
});
