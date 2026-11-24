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

export function defineNotificationKind<const Slug extends string, const Key extends string>(kind: NotificationKind<Slug, Key>): NotificationKind<Slug, Key> {
  return kind;
}
