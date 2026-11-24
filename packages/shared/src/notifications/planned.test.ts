import { describe, expect, test } from "vitest";
import { copy, formatTime } from "../copy/index.js";
import { type Settings, settingDefinitions } from "../settings/settings.js";
import { type DerivedNotification, deriveNotifications, notificationOpens, notificationWords } from "./derive.js";
import type { NotificationFacts, PlannedInteraction } from "./facts.js";

const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])) as Settings;

const call = "0192f0a0-0000-7000-8000-000000000201";
const meeting = "0192f0a0-0000-7000-8000-000000000202";

const facts = (planned: PlannedInteraction[]): NotificationFacts => ({ waiting: { subjects: [], messages: {}, next: null }, planned });

const planned = (occurredAt: string, id = call): PlannedInteraction => ({ id, name: "Call with Lena Hartmann", occurredAt });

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
        facts: { name: "Call with Lena Hartmann", startsAt: "2026-11-23T14:00:00.000Z" },
      },
    ]);
    expect(next).toBe("2026-11-23T13:59:00.000Z");
    expect(notificationOpens(derived[0] as DerivedNotification)).toEqual({ to: `/interactions/${call}` });
  });

  test("is not shown a moment before its lead, and says when it will be", () => {
    expect(derive("2026-11-23T12:59:59.999Z", [planned("2026-11-23T14:00:00.000Z")])).toEqual({ derived: [], next: "2026-11-23T13:00:00.000Z" });
    expect(derive("2026-11-23T13:44:59.999Z", [planned("2026-11-23T14:00:00.000Z")], { reminderLead: "15" }).derived).toEqual([]);
    expect(derive("2026-11-23T13:45:00.000Z", [planned("2026-11-23T14:00:00.000Z")], { reminderLead: "15" }).derived).toHaveLength(1);
  });

  test("leaves when it starts, read the way Last Contact reads a happened Interaction", () => {
    expect(derive("2026-11-23T13:58:59.999Z", [planned("2026-11-23T14:00:00.000Z")]).derived).toHaveLength(1);
    expect(derive("2026-11-23T13:59:00.000Z", [planned("2026-11-23T14:00:00.000Z")])).toEqual({ derived: [], next: null });
  });

  test("a day ahead is 24 hours ahead, across a DST change too", () => {
    const { derived, next } = derive("2026-10-31T14:00:00.000Z", [planned("2026-11-01T14:00:00.000Z"), planned("2026-11-01T15:00:00.000Z", meeting)], { reminderLead: "1440" });
    expect(derived.map(({ key, at }) => ({ key, at }))).toEqual([{ key: `planned:${call}`, at: "2026-10-31T14:00:00.000Z" }]);
    expect(next).toBe("2026-10-31T15:00:00.000Z");
  });

  test("is left out while its switch is off", () => {
    expect(derive("2026-11-23T13:30:00.000Z", [planned("2026-11-23T14:00:00.000Z")], { notifyPlanned: false })).toEqual({ derived: [], next: null });
  });

  test("words its start time, saying tomorrow when it is", () => {
    const [today] = derive("2026-11-23T13:30:00.000Z", [planned("2026-11-23T14:00:00.000Z")]).derived;
    const { planned: words } = copy.app.notifications;
    expect(notificationWords(today as DerivedNotification, { today: "2026-11-23" })).toEqual({
      title: "Call with Lena Hartmann",
      detail: words.startsAt(formatTime("2026-11-23T14:00:00.000Z")),
      kind: words.kind,
    });
    expect(notificationWords(today as DerivedNotification, { today: "2026-11-22" })?.detail).toBe(words.startsTomorrow(formatTime("2026-11-23T14:00:00.000Z")));
  });
});
