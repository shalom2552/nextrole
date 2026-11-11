import type { OptionListSlug } from "./option-lists/registry.js";

export type FieldKind =
  | "text"
  | "longText"
  | "richText"
  | "number"
  | "date"
  | "checkbox"
  | "url"
  | "email"
  | "phone"
  | "singleOption"
  | "multiOption"
  | "relation";

export type DateRole = "start" | "end" | "due";

interface FieldBase<Key extends string> {
  key: Key;
  label: string;
}

type OptionFieldKind = "singleOption" | "multiOption";

export type FieldDefinition<Key extends string = string> =
  | (FieldBase<Key> & { kind: "date"; role?: DateRole; list?: never })
  | (FieldBase<Key> & { kind: OptionFieldKind; list: OptionListSlug; role?: never })
  | (FieldBase<Key> & { kind: Exclude<FieldKind, "date" | OptionFieldKind>; role?: never; list?: never });

export interface EntityLabels {
  singular: string;
  plural: string;
}

export interface EntityCapabilities {
  taggable: boolean;
  linkable: boolean;
  inNav: boolean;
}

export interface EntityType<Slug extends string = string, Key extends string = string> {
  slug: Slug;
  labels: EntityLabels;
  titleField: NoInfer<Key>;
  fields: readonly FieldDefinition<Key>[];
  searchable: readonly NoInfer<Key>[];
  capabilities: EntityCapabilities;
}

export function defineEntityType<const Slug extends string, const Key extends string>(
  type: EntityType<Slug, Key>,
): EntityType<Slug, Key> {
  return type;
}

export type EntitySlugOf<Types extends readonly EntityType[]> = Types[number]["slug"];
