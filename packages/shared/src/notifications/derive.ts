import type { NotificationFacts } from "./facts.js";
import type { DeriveContext, NotificationDraft, NotificationWords, WordsContext } from "./kind.js";
import { type DerivingKindSlug, derivingKinds, type NotificationKindSlug } from "./registry.js";

export interface DerivedNotification extends NotificationDraft {
  kind: DerivingKindSlug;
}

export interface Notification extends DerivedNotification {
  read: boolean;
}

export interface NotificationList {
  notifications: Notification[];
  next: string | null;
}

export interface NotificationState {
  key: string;
  cause: string;
  read: boolean;
  dismissed: boolean;
}

export const enabledKinds = (settings: Readonly<Record<string, unknown>>) => derivingKinds.filter((kind) => settings[kind.setting.key] === true);

export function deriveNotifications(facts: NotificationFacts, context: DeriveContext): { derived: DerivedNotification[]; next: string | null } {
  const derived: DerivedNotification[] = [];
  let next: string | null = null;
  for (const kind of enabledKinds(context.settings)) {
    const found = kind.derive(facts, context);
    derived.push(...found.drafts.map((draft) => ({ ...draft, kind: kind.slug })));
    if (found.next !== null && Date.parse(found.next) > context.now.getTime() && (next === null || found.next < next)) next = found.next;
  }
  return { derived, next };
}

const stateFor = (notification: Pick<NotificationDraft, "key" | "cause">, states: ReadonlyMap<string, NotificationState>) => {
  const state = states.get(notification.key);
  return state?.cause === notification.cause ? state : undefined;
};

const newestFirst = (a: DerivedNotification, b: DerivedNotification) => Date.parse(b.at) - Date.parse(a.at) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

export function notificationList(derived: readonly DerivedNotification[], next: string | null, states: readonly NotificationState[]): NotificationList {
  const byKey = new Map(states.map((state) => [state.key, state]));
  const notifications = derived.flatMap((notification) => {
    const state = stateFor(notification, byKey);
    return state?.dismissed ? [] : [{ ...notification, read: state?.read ?? false }];
  });
  return { notifications: notifications.toSorted(newestFirst), next };
}

const kindOf = (slug: NotificationKindSlug) => derivingKinds.find((kind) => kind.slug === slug);

export function notificationWords(notification: DerivedNotification, context: WordsContext): NotificationWords | null {
  return kindOf(notification.kind)?.words(notification as never, context) ?? null;
}

export function notificationOpens(notification: DerivedNotification): { to: string } | null {
  return kindOf(notification.kind)?.opens(notification as never) ?? null;
}
