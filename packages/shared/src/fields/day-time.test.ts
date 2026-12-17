import { afterEach, describe, expect, test, vi } from "vitest";
import { datedFieldsOf, datedItemsOf } from "../calendar/dated.js";
import { copy } from "../copy/index.js";
import { applicationType } from "../entities/applications.js";
import { settingDefinitions, type Settings } from "../settings/settings.js";
import { deriveNotifications } from "../notifications/derive.js";
import { readDate } from "../read-date.js";
import { zonedInstant } from "../zone.js";
import { resolveEntityType } from "./custom-fields.js";
import { dayTimeAt } from "./day-time.js";
import { reminderOf } from "./reminder.js";
import { nextReminder } from "./repeat.js";

const saved = { at: "2026-12-08T00:00:00.000Z", timed: false };
const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])) as Settings;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(["America/Los_Angeles", "Pacific/Auckland"])("a day-only date read in %s", (zone) => {
  test("shows the day it was saved for, not the one before or after", () => {
    vi.stubEnv("TZ", zone);
    expect(readDate(dayTimeAt(saved) ?? "", "2026-12-08")).toBe(copy.common.when.today);
  });

  test("sits on its own day on the Calendar", () => {
    const items = datedItemsOf(
      datedFieldsOf(resolveEntityType(applicationType, [])),
      { id: "a", values: { followUp: { ...saved, note: null } } },
      { from: "2026-12-07", to: "2026-12-09", timeZone: zone, weekStart: "monday" },
    );
    expect(items.map((item) => [item.day, item.at])).toEqual([["2026-12-08", null]]);
  });

  test("a daily repeat moves it to the next day, saved the same way in every zone", () => {
    expect(nextReminder(reminderOf(saved, "daily"), "2026-12-08", zone, "monday")?.at).toBe("2026-12-09T00:00:00.000Z");
  });

  test("is due from that day's midnight where it is read, and not a minute before", () => {
    const reminder = { type: "notes" as const, id: "r", title: "Send thank-you notes", ...saved, repeat: "never" as const, days: [], anchor: null };
    const derive = (at: string) =>
      deriveNotifications(
        { waiting: { subjects: [], messages: {}, next: null }, planned: [], reminders: [reminder], blocks: [] },
        { now: new Date(at), zone, settings: { ...defaults, notifyDigest: false } },
      );
    const midnight = Date.parse(zonedInstant("2026-12-08", "00:00", zone));
    expect(derive(new Date(midnight - 60_000).toISOString()).derived).toEqual([]);
    expect(derive(new Date(midnight).toISOString()).derived.map((found) => found.at)).toEqual([new Date(midnight).toISOString()]);
  });
});
