import { type EntityType, listUsersOutsideFields } from "@jobtracker/shared";
import type { CustomFieldListing } from "../custom-fields/api";

export interface ListUser {
  label: string;
  group: string;
  // The field's page; users outside fields have none.
  to?: string;
}

export const fieldsPagePath = (entityType: string) => `/fields/${entityType}`;
// A built-in field by its key, a custom one by its id.
export const fieldPath = (entityType: string, field: string) => `${fieldsPagePath(entityType)}/${field}`;

// Built-in fields first, then outside users (links), then custom fields in their order. A user list is keyed by its id.
export function listUsage(types: readonly EntityType[], custom: readonly CustomFieldListing[]): Map<string, ListUser[]> {
  const usage = new Map<string, ListUser[]>();
  const add = (slug: string, user: ListUser) => usage.set(slug, [...(usage.get(slug) ?? []), user]);
  for (const type of types) {
    for (const field of type.fields) {
      if (field.list) add(field.list, { label: field.label, group: type.labels.plural, to: fieldPath(type.slug, field.key) });
    }
  }
  for (const user of listUsersOutsideFields) add(user.list, { label: user.field, group: user.label });
  for (const field of custom.toSorted((a, b) => a.position - b.position)) {
    const type = types.find((candidate) => candidate.slug === field.entityType);
    if (field.kind === "list" && type) add(field.list, { label: field.label, group: type.labels.plural, to: fieldPath(type.slug, field.id) });
  }
  return usage;
}
