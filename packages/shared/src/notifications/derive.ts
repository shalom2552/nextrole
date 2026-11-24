import { formatMonthDay, formatWeekday } from "../copy/format.js";
import { copy } from "../copy/index.js";
import type { NotificationFacts } from "./facts.js";
import { type DeriveContext, daysSince, type NotificationDraft, type NotificationWords, type Tallied, type WordsContext } from "./kind.js";
import { type DerivingKindSlug, derivingKinds, type NotificationKindSlug } from "./registry.js";

export interface DerivedNotification extends NotificationDraft {
  kind: DerivingKindSlug;
}

export interface Notification extends DerivedNotification {
  read: boolean;
}

export interface NotificationList {
  notifications: Notification[];
  total: number;
  unread: number;
  next: string | null;
}

export const notificationListLimit = 100;

export interface NotificationState {
  key: string;
  cause: string;
  read: boolean;
  dismissed: boolean;
}

export const enabledKinds = (settings: Readonly<Record<string, unknown>>) => derivingKinds.filter((kind) => settings[kind.setting.key] === true);

const stateFor = (notification: Pick<NotificationDraft, "key" | "cause">, states: ReadonlyMap<string, NotificationState>) => {
  const state = states.get(notification.key);
  return state?.cause === notification.cause ? state : undefined;
};

export function deriveNotifications(
  facts: NotificationFacts,
  context: DeriveContext,
  states: readonly NotificationState[] = [],
): { derived: DerivedNotification[]; next: string | null } {
  const derived: DerivedNotification[] = [];
  const shown: Tallied[] = [];
  const byKey = new Map(states.map((state) => [state.key, state]));
  let next: string | null = null;
  const kinds = enabledKinds(context.settings);
  for (const kind of [...kinds.filter((kind) => !("summary" in kind)), ...kinds.filter((kind) => "summary" in kind)]) {
    const found = kind.derive(facts, context, shown);
    for (const draft of found.drafts) {
      derived.push({ ...draft, kind: kind.slug });
      if (!stateFor(draft, byKey)?.dismissed) shown.push({ tally: kind.tally?.(draft as never) ?? kind.slug });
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

export function notificationList(derived: readonly DerivedNotification[], next: string | null, states: readonly NotificationState[]): NotificationList {
  const notifications = currentNotifications(derived, states);
  return {
    notifications: notifications.slice(0, notificationListLimit),
    total: notifications.length,
    unread: notifications.filter((notification) => !notification.read).length,
    next,
  };
}

const kindOf = (slug: NotificationKindSlug) => derivingKinds.find((kind) => kind.slug === slug);

export function notificationWords(notification: DerivedNotification, context: WordsContext): NotificationWords | null {
  return kindOf(notification.kind)?.words(notification as never, context) ?? null;
}

export function notificationOpens(notification: DerivedNotification): { to: string } | null {
  return kindOf(notification.kind)?.opens(notification as never) ?? null;
}

export function notificationWhen({ at }: Pick<DerivedNotification, "at">, { today }: WordsContext): string {
  const days = daysSince(at, today);
  if (days === 0) return copy.app.notifications.when.today;
  if (days === 1) return copy.app.notifications.when.yesterday;
  return days < 7 ? formatWeekday(at) : formatMonthDay(at);
}
