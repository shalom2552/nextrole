import { localDay } from "../lists/filters.js";
import type { EntitySlug } from "../registry.js";
import type { KindSettings } from "../settings/settings.js";
import type { NotificationFacts } from "./facts.js";

export interface NotificationToggle<Key extends string = string> {
  key: Key;
  label: string;
  description: string;
  default: boolean;
}

export interface NotificationKind<Slug extends string = string, Key extends string = string> {
  slug: Slug;
  setting: NotificationToggle<Key>;
}

export interface DeriveContext {
  now: Date;
  zone: string;
  settings: KindSettings & Readonly<Record<string, unknown>>;
}

export interface NotificationRecord {
  type: EntitySlug;
  id: string;
}

export interface NotificationDraft<Facts = unknown> {
  key: string;
  cause: string;
  at: string;
  record: NotificationRecord | null;
  facts: Facts;
}

export interface Derived<Facts = unknown> {
  drafts: readonly NotificationDraft<Facts>[];
  next: string | null;
}

export interface WordsContext {
  today: string;
}

export interface NotificationWords {
  title: string;
  detail: string;
  kind: string;
}

export interface Tallied {
  tally: string;
}

export interface NotificationRule<Facts = unknown> {
  derive: (facts: NotificationFacts, context: DeriveContext, others: readonly Tallied[]) => Derived<Facts>;
  summary?: true;
  tally?: (notification: NotificationDraft<Facts>) => string;
  words: (notification: NotificationDraft<Facts>, context: WordsContext) => NotificationWords;
  opens: (notification: NotificationDraft<Facts>) => { to: string } | null;
}

export interface DerivingKind<Slug extends string = string, Key extends string = string, Facts = unknown>
  extends NotificationKind<Slug, Key>,
    NotificationRule<Facts> {}

export function defineNotificationKind<const Slug extends string, const Key extends string, Facts>(kind: DerivingKind<Slug, Key, Facts>): DerivingKind<Slug, Key, Facts>;
export function defineNotificationKind<const Slug extends string, const Key extends string>(kind: NotificationKind<Slug, Key>): NotificationKind<Slug, Key>;
export function defineNotificationKind(kind: NotificationKind): NotificationKind {
  return kind;
}

export const opensRecord = ({ record }: NotificationDraft): { to: string } | null => (record ? { to: `/${record.type}/${record.id}` } : null);

const dayMs = 86_400_000;

const dayNumber = (day: string) => {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, date) / dayMs;
};

export function daysSince(at: string, today: string): number {
  const day = localDay(at);
  return day === null ? 0 : Math.max(0, dayNumber(today) - dayNumber(day));
}
