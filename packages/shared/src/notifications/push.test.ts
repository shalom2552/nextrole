import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { settingDefaults } from "../settings/settings.js";
import { zonedInstant } from "../zone.js";
import type { DerivedNotification } from "./derive.js";
import { buildPushMessages, isPushReady, nextPushAt, notificationTargetUrl, pushBundleTag, pushInboxUrl } from "./push.js";

const zone = "Europe/Berlin";

const contextAt = (iso: string, digestTime = "08:30") => ({
  now: new Date(iso),
  zone,
  settings: { ...settingDefaults, digestTime },
});

const followUp = (n: number, timed: boolean, at: string): DerivedNotification => ({
  key: `followUpDue:contacts:00000000-0000-7000-8000-00000000000${n}`,
  kind: "followUpDue",
  cause: at,
  at,
  record: { type: "contacts", id: `00000000-0000-7000-8000-00000000000${n}` },
  facts: { name: `Contact ${n}`, note: null, timed },
});

const blockStart = (at: string, startsAt: string): DerivedNotification => ({
  key: "blockStart:00000000-0000-7000-8000-000000000010",
  kind: "blockStart",
  cause: startsAt,
  at,
  record: { type: "blocks", id: "00000000-0000-7000-8000-000000000010" },
  facts: { name: "Prep", startsAt, started: false, day: "2026-11-24", on: "2026-11-24" },
});

describe("isPushReady and nextPushAt", () => {
  test("timed notifications are ready at their due instant", () => {
    const due = zonedInstant("2026-11-24", "06:15", zone);
    const notification = followUp(1, true, due);
    expect(isPushReady(notification, contextAt(due))).toBe(true);
    expect(isPushReady(notification, contextAt(zonedInstant("2026-11-24", "06:14", zone)))).toBe(false);
  });

  test("day-only notifications wait until Digest Time and schedule nextPushAt for it", () => {
    const midnight = zonedInstant("2026-11-24", "00:00", zone);
    const digest = zonedInstant("2026-11-24", "08:30", zone);
    const notification = followUp(1, false, midnight);

    expect(isPushReady(notification, contextAt(midnight))).toBe(false);
    expect(isPushReady(notification, contextAt(zonedInstant("2026-11-24", "08:29", zone)))).toBe(false);
    expect(isPushReady(notification, contextAt(digest))).toBe(true);

    expect(nextPushAt([notification], null, contextAt(midnight))).toBe(digest);
    expect(nextPushAt([notification], zonedInstant("2026-11-24", "10:00", zone), contextAt(midnight))).toBe(digest);
    expect(nextPushAt([notification], zonedInstant("2026-11-24", "07:00", zone), contextAt(midnight))).toBe(zonedInstant("2026-11-24", "07:00", zone));
  });

  test("day-only notifications wait for the next Digest Day while timed ones still ring", () => {
    const digestDays = [0, 1, 2, 3, 4];
    const on = (iso: string) => {
      const context = contextAt(iso);
      return { ...context, settings: { ...context.settings, digestDays } };
    };
    const friday = zonedInstant("2026-11-27", "00:00", zone);
    const sunday = zonedInstant("2026-11-29", "08:30", zone);
    const untimed = followUp(1, false, friday);
    expect(isPushReady(untimed, on(zonedInstant("2026-11-28", "12:00", zone)))).toBe(false);
    expect(nextPushAt([untimed], null, on(friday))).toBe(sunday);
    expect(isPushReady(untimed, on(sunday))).toBe(true);

    const due = zonedInstant("2026-11-27", "10:00", zone);
    expect(isPushReady(followUp(2, true, due), on(due))).toBe(true);
  });

  test("overdue day-only notifications from an earlier day are ready immediately", () => {
    const yesterday = zonedInstant("2026-11-23", "00:00", zone);
    const notification = followUp(1, false, yesterday);
    expect(isPushReady(notification, contextAt(zonedInstant("2026-11-24", "01:00", zone)))).toBe(true);
  });
});

describe("notificationTargetUrl", () => {
  test("builds plain paths and query strings", () => {
    expect(notificationTargetUrl(null)).toBe("/");
    expect(notificationTargetUrl({ to: "/contacts/123" })).toBe("/contacts/123");
    expect(notificationTargetUrl({ to: "/calendar", search: { day: "2026-11-24", block: "abc", on: "2026-11-24" } })).toBe("/calendar?day=2026-11-24&block=abc&on=2026-11-24");
  });
});

describe("buildPushMessages", () => {
  test("sends one message per notification up to three", () => {
    const at = zonedInstant("2026-11-24", "09:00", zone);
    const startsAt = zonedInstant("2026-11-24", "09:15", zone);
    const items = [followUp(1, true, at), followUp(2, true, at), blockStart(at, startsAt)];
    const messages = buildPushMessages(items, { today: "2026-11-24" }, 5);

    expect(messages).toHaveLength(3);
    expect(messages[0]).toMatchObject({
      title: copy.app.notifications.followUpDue.title("Contact 1"),
      tag: items[0]?.key,
      url: "/contacts/00000000-0000-7000-8000-000000000001",
      unread: 5,
      key: items[0]?.key,
      cause: at,
    });
    expect(messages[2]).toMatchObject({
      title: "Prep",
      tag: items[2]?.key,
      url: "/calendar?day=2026-11-24&block=00000000-0000-7000-8000-000000000010&on=2026-11-24",
      unread: 5,
    });
  });

  test("bundles more than three notifications into one summary opening the inbox", () => {
    const at = zonedInstant("2026-11-24", "09:00", zone);
    const items = [followUp(1, true, at), followUp(2, true, at), followUp(3, true, at), followUp(4, true, at)];
    const messages = buildPushMessages(items, { today: "2026-11-24" }, 4);

    expect(messages).toEqual([
      {
        title: copy.app.notifications.push.bundleTitle(4),
        body: [copy.app.notifications.followUpDue.title("Contact 1"), copy.app.notifications.followUpDue.title("Contact 2"), copy.app.notifications.push.bundleMore(2)].join(copy.common.separator),
        tag: pushBundleTag,
        url: pushInboxUrl,
        unread: 4,
      },
    ]);
  });
});
