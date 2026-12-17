import { describe, expect, test } from "vitest";
import { type BlockAlert, blockAlertsOf } from "../calendar/block-alerts.js";
import { copy, formatTime } from "../copy/index.js";
import { blockValues } from "../entities/blocks.js";
import { reminderOf } from "../fields/reminder.js";
import { type Settings, settingDefaults } from "../settings/settings.js";
import { type DerivedNotification, deriveNotifications, notificationOpens, notificationWords } from "./derive.js";

const id = "0192f0a0-0000-7000-8000-000000000401";
const part = "0192f0a0-0000-7000-8000-000000000402";
const hours = (day: string, from: string, to: string) => ({ start: `${day}T${from}:00.000Z`, end: `${day}T${to}:00.000Z` });

const block = (remind: number | null, values: object = blockValues(hours("2026-11-23", "09:00", "10:00"))) => ({ id, values: { name: "Outreach", remind, ...values } });

const daily = (until?: string) => blockValues(hours("2026-11-16", "09:00", "10:00"), reminderOf({ at: "2026-11-16T09:00:00.000Z", timed: true }, "daily", { until: until ?? null }));

const changed = (day: string, values: object) => ({ id: part, values: { name: "Outreach", series: id, seriesDay: day, skipped: false, ...values } });

const derive = (at: string, blocks: BlockAlert[], settings: Partial<Settings> = {}, zone = "UTC") =>
  deriveNotifications(
    { waiting: { subjects: [], messages: {}, next: null }, planned: [], reminders: [], blocks },
    { now: new Date(at), zone, settings: { ...settingDefaults, notifyDigest: false, ...settings } },
  );

const starts = (at: string, blocks: BlockAlert[]) => derive(at, blocks).derived.map((found) => found.cause);

describe("a one-off Block", () => {
  const alert = blockAlertsOf([block(15)]);

  test("shows from its Remind time until it ends, opening its day on the Calendar", () => {
    expect(derive("2026-11-23T08:44:59.999Z", alert)).toEqual({ derived: [], next: "2026-11-23T08:45:00.000Z" });
    const { derived, next } = derive("2026-11-23T08:45:00.000Z", alert);
    expect(derived).toEqual([
      {
        kind: "blockStart",
        key: `blockStart:${id}`,
        cause: "2026-11-23T09:00:00.000Z",
        at: "2026-11-23T08:45:00.000Z",
        record: { type: "blocks", id },
        facts: { name: "Outreach", startsAt: "2026-11-23T09:00:00.000Z", started: false, day: "2026-11-23", on: null },
      },
    ]);
    expect(next).toBe("2026-11-23T09:00:00.000Z");
    expect(notificationOpens(derived[0] as DerivedNotification)).toEqual({ to: "/calendar", search: { day: "2026-11-23", block: id } });
    expect(derive("2026-11-23T09:30:00.000Z", alert)).toMatchObject({ derived: [{ facts: { started: true } }], next: "2026-11-23T10:00:00.000Z" });
    expect(derive("2026-11-23T10:00:00.000Z", alert)).toEqual({ derived: [], next: null });
  });

  test("rings at its start with no time before, and never with Remind off or its switch off", () => {
    expect(derive("2026-11-23T08:59:59.999Z", blockAlertsOf([block(0)]))).toEqual({ derived: [], next: "2026-11-23T09:00:00.000Z" });
    expect(starts("2026-11-23T09:00:00.000Z", blockAlertsOf([block(0)]))).toEqual(["2026-11-23T09:00:00.000Z"]);
    expect(blockAlertsOf([block(null)])).toEqual([]);
    expect(derive("2026-11-23T09:00:00.000Z", alert, { notifyBlockStart: false })).toEqual({ derived: [], next: null });
  });

  test("says when it starts or started, naming the day when it is not today", () => {
    const words = copy.app.notifications;
    const time = formatTime("2026-11-23T09:00:00.000Z");
    const detail = (at: string, today: string) => notificationWords(derive(at, blockAlertsOf([block(4320)])).derived[0] as DerivedNotification, { today })?.detail;
    expect(detail("2026-11-20T09:00:00.000Z", "2026-11-20")).toBe(words.planned.startsAt(time, "Monday"));
    expect(detail("2026-11-23T08:00:00.000Z", "2026-11-23")).toBe(words.planned.startsAt(time));
    expect(detail("2026-11-23T09:00:00.000Z", "2026-11-23")).toBe(words.blockStart.startedAt(time));
  });
});

describe("a repeating Block", () => {
  test("rings for each of its days, one at a time, the newest in the place of the last", () => {
    const alert = blockAlertsOf([block(15, daily())]);
    expect(starts("2026-11-23T08:50:00.000Z", alert)).toEqual(["2026-11-23T09:00:00.000Z"]);
    expect(derive("2026-11-23T12:00:00.000Z", alert)).toEqual({ derived: [], next: "2026-11-24T08:45:00.000Z" });
    const daysBefore = blockAlertsOf([block(2880, daily())]);
    expect(starts("2026-11-23T08:59:59.000Z", daysBefore)).toEqual(["2026-11-24T09:00:00.000Z"]);
    expect(starts("2026-11-23T09:00:00.000Z", daysBefore)).toEqual(["2026-11-25T09:00:00.000Z"]);
  });

  test("keeps its clock time in the browser's zone across a DST change", () => {
    const rule = reminderOf({ at: "2026-10-24T07:00:00.000Z", timed: true }, "daily");
    const alert = blockAlertsOf([block(0, blockValues({ start: rule.at, end: "2026-10-24T08:00:00.000Z" }, rule))]);
    expect(derive("2026-10-24T12:00:00.000Z", alert, {}, "Europe/Berlin").next).toBe("2026-10-25T08:00:00.000Z");
  });

  test("skips a deleted day, follows a moved one and stops after its last day", () => {
    const deleted = blockAlertsOf([block(15, daily()), changed("2026-11-23", { ...blockValues(hours("2026-11-23", "09:00", "10:00")), skipped: true })]);
    expect(derive("2026-11-23T08:50:00.000Z", deleted)).toEqual({ derived: [], next: "2026-11-24T08:45:00.000Z" });

    const moved = blockAlertsOf([block(15, daily()), changed("2026-11-23", { ...blockValues(hours("2026-11-23", "14:00", "15:00")), name: "Alumni Outreach" })]);
    expect(derive("2026-11-23T08:50:00.000Z", moved)).toEqual({ derived: [], next: "2026-11-23T13:45:00.000Z" });
    const [found] = derive("2026-11-23T13:45:00.000Z", moved).derived;
    expect(found).toMatchObject({ key: `blockStart:${id}`, facts: { name: "Alumni Outreach", on: "2026-11-23" } });
    expect(notificationOpens(found as DerivedNotification)).toEqual({ to: "/calendar", search: { day: "2026-11-23", block: id, on: "2026-11-23" } });

    expect(derive("2026-11-23T12:00:00.000Z", blockAlertsOf([block(15, daily("2026-11-23"))]))).toEqual({ derived: [], next: null });
  });
});
