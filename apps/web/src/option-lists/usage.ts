import { copy, type CustomFieldDefinition, type EntityType, listUsersOutsideFields, managedFields, profileFields } from "@nextrole/shared";
import { profileNavItem } from "../profile/nav";
import { fieldPath } from "./paths";

export interface ListUser {
  label: string;
  group: string;
  to?: string;
}

export function listUsage(types: readonly EntityType[], custom: readonly CustomFieldDefinition[]): Map<string, ListUser[]> {
  const usage = new Map<string, ListUser[]>();
  const add = (slug: string, user: ListUser) => usage.set(slug, [...(usage.get(slug) ?? []), user]);
  for (const type of types) {
    for (const field of managedFields(type)) {
      if (field.list) add(field.list, { label: field.label, group: type.labels.title.many, to: fieldPath(type.slug, field.key) });
    }
  }
  for (const user of listUsersOutsideFields) add(user.list, { label: user.label, group: user.group });
  for (const field of custom.toSorted((a, b) => a.position - b.position)) {
    const type = types.find((candidate) => candidate.slug === field.entityType);
    if (field.kind === "list" && type) add(field.list, { label: field.label, group: type.labels.title.many, to: fieldPath(type.slug, field.id) });
  }
  for (const field of profileFields) {
    if (field.kind === "singleOption" || field.kind === "multiOption") add(field.list, { label: field.label, group: copy.app.settings.profile.title, to: profileNavItem.path });
  }
  return usage;
}
