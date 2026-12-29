import { copy } from "../copy/index.js";
import { daysAfter, weekDays, weekdayOf } from "../days.js";
import { zonedDay, zonedInstant } from "../zone.js";
import { type DerivedNotification, isDayOnlyNotification, notificationOpens, notificationWords } from "./derive.js";
import type { DeriveContext, NotificationTarget, WordsContext } from "./kind.js";

export const pushBundleThreshold = 3;
export const pushBundleTag = "nextrole-bundle";
export const pushInboxParam = "notifications";
export const pushInboxValue = "1";
export const pushInboxUrl = `/?${pushInboxParam}=${pushInboxValue}`;

export interface PushMessage {
  title: string;
  body: string;
  tag: string;
  url: string;
  unread: number;
  key?: string;
  cause?: string;
}

export function notificationTargetUrl(target: NotificationTarget | null): string {
  if (!target) return "/";
  const entries = target.search ? Object.entries(target.search) : [];
  return entries.length > 0 ? `${target.to}?${new URLSearchParams(entries).toString()}` : target.to;
}

const digestDayFrom = (day: string, days: readonly number[]) => Array.from({ length: weekDays }, (_, ahead) => daysAfter(day, ahead)).find((next) => days.includes(weekdayOf(next))) ?? day;

export function pushReadyAt(notification: DerivedNotification, context: Pick<DeriveContext, "zone" | "settings">): number {
  const at = Date.parse(notification.at);
  if (!isDayOnlyNotification(notification)) return at;
  const day = zonedDay(new Date(at), context.zone);
  return Date.parse(zonedInstant(digestDayFrom(day, context.settings.digestDays), context.settings.digestTime, context.zone));
}

export function isPushReady(notification: DerivedNotification, context: DeriveContext): boolean {
  return pushReadyAt(notification, context) <= context.now.getTime();
}

export function nextPushAt(derived: readonly DerivedNotification[], derivedNext: string | null, context: DeriveContext): string | null {
  const now = context.now.getTime();
  let earliest = derivedNext !== null && Date.parse(derivedNext) > now ? Date.parse(derivedNext) : null;
  for (const notification of derived) {
    const ready = pushReadyAt(notification, context);
    if (ready > now && (earliest === null || ready < earliest)) earliest = ready;
  }
  return earliest === null ? null : new Date(earliest).toISOString();
}

export function buildPushMessages(notifications: readonly DerivedNotification[], context: WordsContext, unread: number): PushMessage[] {
  const items = notifications.flatMap((notification) => {
    const words = notificationWords(notification, context);
    return words ? [{ notification, words }] : [];
  });
  if (items.length === 0) return [];
  if (items.length <= pushBundleThreshold) {
    return items.map(({ notification, words }) => ({
      title: words.title,
      body: words.detail,
      tag: notification.key,
      url: notificationTargetUrl(notificationOpens(notification)),
      unread,
      key: notification.key,
      cause: notification.cause,
    }));
  }
  const preview = items.slice(0, 2).map(({ words }) => words.title);
  const rest = items.length - preview.length;
  const parts = rest > 0 ? [...preview, copy.app.notifications.push.bundleMore(rest)] : preview;
  return [
    {
      title: copy.app.notifications.push.bundleTitle(items.length),
      body: parts.join(copy.common.separator),
      tag: pushBundleTag,
      url: pushInboxUrl,
      unread,
    },
  ];
}
