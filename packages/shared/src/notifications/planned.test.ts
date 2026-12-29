import { afterEach, describe, expect, test, vi } from "vitest";
import { copy, formatTime } from "../copy/index.js";
import { type Settings, settingDefinitions } from "../settings/settings.js";
import { type DerivedNotification, deriveNotifications, type NotificationState, notificationList, notificationOpens, notificationWords } from "./derive.js";
import type { NotificationFacts, PlannedInteraction } from "./facts.js";

const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])) as Settings;

const call = "0192f0a0-0000-7000-8000-000000000201";
const meeting = "0192f0a0-0000-7000-8000-000000000202";

const facts = (planned: PlannedInteraction[]): NotificationFacts => ({ waiting: { subjects: [], messages: {}, next: null }, planned, reminders: [], blocks: [] });

const planned = (occurredAt: string, id = call, updatedAt = "2026-11-20T09:00:00.000Z"): PlannedInteraction => ({ id, name: "Call with Lena Hartmann", occurredAt, updatedAt });

const derive = (at: string, given: PlannedInteraction[], settings: Partial<Settings> = {}) =>
  deriveNotifications(facts(given), { now: new Date(at), zone: "Europe/Berlin", settings: { ...defaults, notifyDigest: false, ...settings } });

describe("a planned Interaction", () => {
  test("shows from Remind Me Before ahead of its start, caused by its start, opening the Interaction", () => {
    const { derived, next } = derive("2026-11-23T13:00:00.000Z", [planned("2026-11-23T14:00:00.000Z")]);
    expect(derived).toEqual([
      {
        kind: "planned",
        key: `planned:${call}`,
        cause: "2026-11-23T14:00:00.000Z",
        at: "2026-11-23T13:00:00.000Z",
        record: { type: "interactions", id: call },
        facts: { name: "Call with Lena Hartmann", startsAt: "2026-11-23T14:00:00.000Z", passed: false },
      },
    ]);
    expect(next).toBe("2026-11-23T13:59:00.000Z");
    expect(notificationOpens(derived[0] as DerivedNotification)).toEqual({ to: `/interactions/${call}` });
  });

  test("is not shown a moment before its lead, and says when it will be", () => {
    expect(derive("2026-11-23T12:59:59.999Z", [planned("2026-11-23T14:00:00.000Z")])).toEqual({ derived: [], next: "2026-11-23T13:00:00.000Z" });
    expect(derive("2026-11-23T13:44:59.999Z", [planned("2026-11-23T14:00:00.000Z")], { reminderLead: 15 }).derived).toEqual([]);
    expect(derive("2026-11-23T13:45:00.000Z", [planned("2026-11-23T14:00:00.000Z")], { reminderLead: 15 }).derived).toHaveLength(1);
  });

  test("a day ahead is 24 hours ahead, across a DST change too", () => {
    const { derived, next } = derive("2026-10-31T14:00:00.000Z", [planned("2026-11-01T14:00:00.000Z"), planned("2026-11-01T15:00:00.000Z", meeting)], { reminderLead: 1440 });
    expect(derived.map(({ key, at }) => ({ key, at }))).toEqual([{ key: `planned:${call}`, at: "2026-10-31T14:00:00.000Z" }]);
    expect(next).toBe("2026-10-31T15:00:00.000Z");
  });

  test("is left out while its switch is off", () => {
    expect(derive("2026-11-23T13:30:00.000Z", [planned("2026-11-23T14:00:00.000Z")], { notifyPlanned: false })).toEqual({ derived: [], next: null });
    expect(derive("2026-11-23T15:00:00.000Z", [planned("2026-11-23T14:00:00.000Z")], { notifyPlanned: false })).toEqual({ derived: [], next: null });
  });

  test("words its start time, naming the day when it is not today", () => {
    const [today] = derive("2026-11-23T13:30:00.000Z", [planned("2026-11-23T14:00:00.000Z")]).derived;
    const { planned: words } = copy.app.notifications;
    expect(notificationWords(today as DerivedNotification, { today: "2026-11-23" })).toEqual({
      title: "Call with Lena Hartmann",
      detail: words.startsAt(formatTime("2026-11-23T14:00:00.000Z")),
      kind: words.kind,
      dismissed: copy.app.notifications.dismissed,
    });
    expect(notificationWords(today as DerivedNotification, { today: "2026-11-22" })?.detail).toBe(words.startsAt(formatTime("2026-11-23T14:00:00.000Z"), copy.common.near.tomorrow));
    expect(notificationWords(today as DerivedNotification, { today: "2026-11-20" })?.detail).toBe(words.startsAt(formatTime("2026-11-23T14:00:00.000Z"), "Monday"));
  });
});

describe("a planned Interaction whose time has passed", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const asks = {
    kind: "planned",
    key: `planned:${call}`,
    cause: "2026-11-23T13:59:00.000Z",
    at: "2026-11-23T14:00:00.000Z",
    record: { type: "interactions", id: call },
    facts: { name: "Call with Lena Hartmann", startsAt: "2026-11-23T14:00:00.000Z", passed: true },
  };

  test("stays from its start, read the way Last Contact reads a happened Interaction, asking whether it happened", () => {
    expect(derive("2026-11-23T13:58:59.999Z", [planned("2026-11-23T14:00:00.000Z")]).derived).toMatchObject([{ facts: { passed: false } }]);
    const { derived, next } = derive("2026-11-23T13:59:00.000Z", [planned("2026-11-23T14:00:00.000Z")]);
    expect(derived).toEqual([asks]);
    expect(next).toBe("2026-11-30T14:00:00.000Z");
    expect(notificationOpens(derived[0] as DerivedNotification)).toEqual({ to: `/interactions/${call}` });
  });

  test("ends 7 days after its time", () => {
    expect(derive("2026-11-30T13:59:59.999Z", [planned("2026-11-23T14:00:00.000Z")]).derived).toEqual([asks]);
    expect(derive("2026-11-30T14:00:00.000Z", [planned("2026-11-23T14:00:00.000Z")])).toEqual({ derived: [], next: null });
  });

  test("is left out when the Interaction was logged or edited after its time", () => {
    expect(derive("2026-11-23T15:00:00.000Z", [planned("2026-11-23T14:00:00.000Z", call, "2026-11-23T13:59:00.000Z")])).toEqual({ derived: [], next: null });
    expect(derive("2026-11-23T15:00:00.000Z", [planned("2026-11-23T14:00:00.000Z", call, "2026-11-23T13:58:59.999Z")]).derived).toEqual([asks]);
  });

  test("comes back unread when it was read or dismissed before its time, and a dismissed one stays gone", () => {
    const { derived, next } = derive("2026-11-23T15:00:00.000Z", [planned("2026-11-23T14:00:00.000Z")]);
    const before: NotificationState = { key: `planned:${call}`, cause: "2026-11-23T14:00:00.000Z", read: true, dismissed: true };
    expect(notificationList(derived, next, [before]).notifications).toEqual([{ ...asks, read: false }]);
    expect(notificationList(derived, next, [{ ...before, cause: asks.cause }])).toMatchObject({ notifications: [], total: 0 });
  });

  test("words the day it was planned for in the browser's zone, west of UTC too, as it ages", () => {
    vi.stubEnv("TZ", "America/New_York");
    const startsAt = "2026-11-24T03:00:00.000Z";
    const [asking] = derive("2026-11-24T04:00:00.000Z", [planned(startsAt)]).derived;
    const { planned: words } = copy.app.notifications;
    const time = formatTime(startsAt);
    const said = (today: string) => notificationWords(asking as DerivedNotification, { today });
    expect(said("2026-11-23")).toEqual({
      title: words.happened("Call with Lena Hartmann"),
      detail: words.plannedFor(copy.common.near.today, time),
      kind: words.kind,
      dismissed: words.markedHappened("Call with Lena Hartmann"),
    });
    expect(said("2026-11-23")?.title).toBe("Did the Call with Lena Hartmann Happen?");
    expect(said("2026-11-24")?.detail).toBe(words.plannedFor(copy.common.near.yesterday, time));
    expect(said("2026-11-25")?.detail).toBe(words.plannedFor("Nov 23", time));
  });
});
