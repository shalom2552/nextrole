import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { type Settings, settingDefinitions } from "../settings/settings.js";
import { type DerivedNotification, deriveNotifications, type NotificationState, notificationOpens, notificationWords } from "./derive.js";
import type { NotificationFacts, WaitingSubject } from "./facts.js";
import { notificationKinds } from "./registry.js";

const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])) as Settings;

const due = (id: string): WaitingSubject => ({
  type: "contacts",
  id,
  name: "Lena Hartmann",
  state: "followUpDue",
  cause: { at: "2026-10-20T09:00:00.000Z", interaction: null },
  thread: null,
  followUp: null,
});

const quiet = (id: string): WaitingSubject => ({ ...due(id), state: "quiet", cause: { at: "2026-10-20T09:00:00.000Z", interaction: id } });

const facts = (subjects: WaitingSubject[]): NotificationFacts => ({
  waiting: { subjects, messages: {}, next: null },
  planned: [{ id: "call", name: "Call with Lena Hartmann", occurredAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-11-01T09:00:00.000Z" }],
  reminders: [],
  blocks: [],
});

const something = facts([due("a"), quiet("b"), quiet("c")]);

const derive = (at: string, zone: string, given = something, settings: Partial<Settings> = {}, states: NotificationState[] = []) =>
  deriveNotifications(given, { now: new Date(at), zone, settings: { ...defaults, ...settings } }, states);

const digestOf = (found: { derived: DerivedNotification[] }) => found.derived.find((notification) => notification.kind === "digest");

describe("the daily digest", () => {
  test("shows from Digest Time in the browser's zone, west of UTC on the day clocks fall back", () => {
    const before = derive("2026-11-01T13:29:59.999Z", "America/New_York");
    expect(digestOf(before)).toBeUndefined();
    expect(before.next).toBe("2026-11-01T13:30:00.000Z");

    const after = derive("2026-11-01T13:30:00.000Z", "America/New_York");
    expect(digestOf(after)).toEqual({
      kind: "digest",
      key: "digest",
      cause: "2026-11-01",
      at: "2026-11-01T13:30:00.000Z",
      record: null,
      facts: { counts: { followUpDue: 1, quiet: 2 } },
    });
    expect(after.next).toBe("2026-11-02T05:00:00.000Z");
  });

  test("stays until local midnight, then the next day is a new cause", () => {
    const late = derive("2026-11-01T03:59:59.999Z", "America/New_York");
    expect(digestOf(late)).toMatchObject({ cause: "2026-10-31", at: "2026-10-31T12:30:00.000Z" });
    expect(late.next).toBe("2026-11-01T04:00:00.000Z");
    const midnight = derive("2026-11-01T04:00:00.000Z", "America/New_York");
    expect(digestOf(midnight)).toBeUndefined();
    expect(midnight.next).toBe("2026-11-01T13:30:00.000Z");
  });

  test("follows Digest Time east of UTC on the day clocks spring forward", () => {
    const before = derive("2026-03-29T04:59:59.999Z", "Europe/Berlin", something, { digestTime: "07:00" });
    expect(digestOf(before)).toBeUndefined();
    expect(before.next).toBe("2026-03-29T05:00:00.000Z");
    const after = derive("2026-03-29T05:00:00.000Z", "Europe/Berlin", something, { digestTime: "07:00" });
    expect(digestOf(after)).toMatchObject({ cause: "2026-03-29", at: "2026-03-29T05:00:00.000Z" });
    expect(after.next).toBe("2026-03-29T22:00:00.000Z");
  });

  test("is left out when no other kind has anything to say, or only a kind that is off", () => {
    expect(derive("2026-11-23T12:00:00.000Z", "UTC", facts([]))).toEqual({ derived: [], next: "2026-11-24T00:00:00.000Z" });
    expect(digestOf(derive("2026-11-23T12:00:00.000Z", "UTC", facts([due("a")]), { notifyFollowUpDue: false }))).toBeUndefined();
  });

  test("is left out on a day that is not a Digest Day, and comes back on the next one", () => {
    const digestDays = [0, 1, 2, 3, 4];
    const friday = derive("2026-11-27T12:00:00.000Z", "UTC", something, { digestDays });
    expect(digestOf(friday)).toBeUndefined();
    expect(friday.derived).toHaveLength(3);
    expect(friday.next).toBe("2026-11-28T00:00:00.000Z");
    expect(digestOf(derive("2026-11-29T12:00:00.000Z", "UTC", something, { digestDays }))).toMatchObject({ cause: "2026-11-29" });
  });

  test("is left out while its switch is off", () => {
    expect(digestOf(derive("2026-11-23T12:00:00.000Z", "UTC", something, { notifyDigest: false }))).toBeUndefined();
  });

  test("counts the other kinds as of now and opens the Dashboard", () => {
    const digest = digestOf(derive("2026-11-23T12:00:00.000Z", "UTC")) as DerivedNotification;
    const { digest: words, separator } = { ...copy.app.notifications, separator: copy.common.separator };
    expect(notificationWords(digest, { today: "2026-11-23" })).toEqual({
      title: words.title,
      detail: [words.counts.followUpDue(1), words.counts.quiet(2)].join(separator),
      kind: words.kind,
      dismissed: copy.app.notifications.dismissed,
    });
    expect(notificationOpens(digest)).toEqual({ to: "/" });
  });

  test("counts only what is not dismissed, so it matches the inbox", () => {
    const { derived } = derive("2026-11-23T12:00:00.000Z", "UTC");
    const states = (keys: string[], cause?: string): NotificationState[] =>
      derived.filter((found) => keys.includes(found.key)).map((found) => ({ key: found.key, cause: cause ?? found.cause, read: true, dismissed: true }));
    expect(digestOf(derive("2026-11-23T12:00:00.000Z", "UTC", something, {}, states(["quiet:b"])))?.facts).toEqual({ counts: { followUpDue: 1, quiet: 1 } });
    expect(digestOf(derive("2026-11-23T12:00:00.000Z", "UTC", something, {}, states(["quiet:b"], "2026-10-01T00:00:00.000Z")))?.facts).toEqual({
      counts: { followUpDue: 1, quiet: 2 },
    });
    expect(digestOf(derive("2026-11-23T12:00:00.000Z", "UTC", something, {}, states(["quiet:b", "quiet:c", "followUpDue:contacts:a"])))).toBeUndefined();
  });

  test("counts planned Interactions whose time has passed apart from those ahead", () => {
    const planned = [
      { id: "ahead", name: "Call with Lena Hartmann", occurredAt: "2026-11-23T12:30:00.000Z", updatedAt: "2026-11-20T09:00:00.000Z" },
      { id: "passed", name: "Call with Mia Schröder", occurredAt: "2026-11-22T12:00:00.000Z", updatedAt: "2026-11-20T09:00:00.000Z" },
      { id: "passed too", name: "Call", occurredAt: "2026-11-21T12:00:00.000Z", updatedAt: "2026-11-20T09:00:00.000Z" },
    ];
    const digest = digestOf(derive("2026-11-23T12:00:00.000Z", "UTC", { waiting: { subjects: [], messages: {}, next: null }, planned, reminders: [], blocks: [] })) as DerivedNotification;
    expect(digest.facts).toEqual({ counts: { planned: 1, plannedPassed: 2 } });
    expect(notificationWords(digest, { today: "2026-11-23" })?.detail).toBe(
      [copy.app.notifications.digest.counts.planned(1), copy.app.notifications.digest.counts.plannedPassed(2)].join(copy.common.separator),
    );
  });

  test("has words to count every other kind", () => {
    const counted = Object.keys(copy.app.notifications.digest.counts);
    expect(notificationKinds.map((kind) => kind.slug).filter((slug) => slug !== "digest" && !counted.includes(slug))).toEqual([]);
  });
});
