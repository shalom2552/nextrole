import type { EntitySlug } from "../registry.js";
import type { KindSettings } from "../settings/settings.js";
import type { NotificationFacts } from "./facts.js";

interface NotificationToggle<Key extends string = string> {
  key: Key;
  label: string;
  description?: string;
  default: boolean;
}

export interface DeriveContext {
  now: Date;
  zone: string;
  settings: KindSettings & Readonly<Record<string, unknown>>;
}

interface NotificationRecord {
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

interface Derived<Facts = unknown> {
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
  dismissed: string;
}

export interface Tallied {
  tally: string;
}

export interface NotificationTarget {
  to: string;
  search?: Readonly<Record<string, string>>;
}

export interface NotificationKind<Slug extends string = string, Key extends string = string, Facts = unknown> {
  slug: Slug;
  setting: NotificationToggle<Key>;
  summary?: true;
  derive(facts: NotificationFacts, context: DeriveContext, others: readonly Tallied[]): Derived<Facts>;
  tally?(notification: NotificationDraft<Facts>): string;
  words(notification: NotificationDraft<Facts>, context: WordsContext): NotificationWords;
  dayOnly?(notification: NotificationDraft<Facts>): boolean;
  opens(notification: NotificationDraft<Facts>): NotificationTarget | null;
}

export const defineNotificationKind = <const Slug extends string, const Key extends string, Facts>(kind: NotificationKind<Slug, Key, Facts>) => kind;

export const opensRecord = <Facts>({ record }: NotificationDraft<Facts>): NotificationTarget | null => (record ? { to: `/${record.type}/${record.id}` } : null);
