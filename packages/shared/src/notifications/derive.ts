import type { Written } from "../changes.js";
import { copy, formatTime } from "../copy/index.js";
import { readDate } from "../read-date.js";
import type { NotificationFacts } from "./facts.js";
import type { DeriveContext, NotificationDraft, NotificationKind, NotificationTarget, NotificationWords, Tallied, WordsContext } from "./kind.js";
import { type NotificationKindSlug, notificationKinds } from "./registry.js";

type DerivedBy<Kind> = Kind extends NotificationKind<infer Slug, string, infer Facts> ? NotificationDraft<Facts> & { kind: Slug } : never;

export type DerivedNotification = DerivedBy<(typeof notificationKinds)[number]>;

export type Notification = DerivedNotification & { read: boolean };

export interface NotificationList {
  notifications: Notification[];
  total: number;
  unread: number;
  next: string | null;
}

export type NotificationRef = Pick<DerivedNotification, "key" | "cause">;

export const sameNotification = (one: NotificationRef, other: NotificationRef) => one.key === other.key && one.cause === other.cause;

export interface NotificationMarked extends Written<NotificationList> {
  marked: NotificationRef[];
}

const notificationListLimit = 100;

export interface NotificationState {
  key: string;
  cause: string;
  read: boolean;
  dismissed: boolean;
}

const kinds: readonly NotificationKind<NotificationKindSlug>[] = notificationKinds;

export const enabledKinds = (settings: Readonly<Record<string, unknown>>) => kinds.filter((kind) => settings[kind.setting.key] === true);

const stateFor = (notification: Pick<NotificationDraft, "key" | "cause">, states: ReadonlyMap<string, NotificationState>) => {
  const state = states.get(notification.key);
  return state && sameNotification(state, notification) ? state : undefined;
};

export function deriveNotifications(facts: NotificationFacts, context: DeriveContext, states: readonly NotificationState[] = []): { derived: DerivedNotification[]; next: string | null } {
  const derived: DerivedNotification[] = [];
  const shown: Tallied[] = [];
  const byKey = new Map(states.map((state) => [state.key, state]));
  let next: string | null = null;
  const enabled = enabledKinds(context.settings);
  for (const kind of [...enabled.filter((kind) => !kind.summary), ...enabled.filter((kind) => kind.summary)]) {
    const found = kind.derive(facts, context, shown);
    for (const draft of found.drafts) {
      derived.push({ ...draft, kind: kind.slug } as DerivedNotification);
      if (!stateFor(draft, byKey)?.dismissed) shown.push({ tally: kind.tally?.(draft) ?? kind.slug });
    }
    if (found.next !== null && Date.parse(found.next) > context.now.getTime() && (next === null || found.next < next)) next = found.next;
  }
  return { derived, next };
}

const newestFirst = (a: DerivedNotification, b: DerivedNotification) => Date.parse(b.at) - Date.parse(a.at) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

export function currentNotifications(derived: readonly DerivedNotification[], states: readonly NotificationState[]): Notification[] {
  const byKey = new Map(states.map((state) => [state.key, state]));
  return derived
    .flatMap((notification) => {
      const state = stateFor(notification, byKey);
      return state?.dismissed ? [] : [{ ...notification, read: state?.read ?? false }];
    })
    .toSorted(newestFirst);
}

export function notificationList(derived: readonly DerivedNotification[], next: string | null, states: readonly NotificationState[], unreadOnly = false): NotificationList {
  const notifications = currentNotifications(derived, states);
  const unread = notifications.filter((notification) => !notification.read);
  return {
    notifications: (unreadOnly ? unread : notifications).slice(0, notificationListLimit),
    total: notifications.length,
    unread: unread.length,
    next,
  };
}

const kindOf = (slug: NotificationKindSlug) => kinds.find((kind) => kind.slug === slug);

export function notificationWords(notification: DerivedNotification, context: WordsContext): NotificationWords | null {
  return kindOf(notification.kind)?.words(notification, context) ?? null;
}

export function notificationOpens(notification: DerivedNotification): NotificationTarget | null {
  return kindOf(notification.kind)?.opens(notification) ?? null;
}

export const momentWords = (at: string, today: string) => readDate(at, today, { near: { ...copy.common.when, today: formatTime(at) } });

export function isDayOnlyNotification(notification: DerivedNotification): boolean {
  return kindOf(notification.kind)?.dayOnly?.(notification) === true;
}

export function notificationWhen(notification: DerivedNotification, { today }: WordsContext): string {
  return isDayOnlyNotification(notification) ? readDate(notification.at, today) : momentWords(notification.at, today);
}
