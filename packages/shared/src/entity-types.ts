import type { OptionListRef, OptionListSlug } from "./option-lists/registry.js";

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
  | "relation"
  | "labeledValues";

export interface LabeledValue {
  id?: string;
  option: string;
  value: string;
}

export type DateRole = "start" | "end" | "due";

interface FieldBase<Key extends string> {
  key: Key;
  label: string;
  placeholder?: string;
  quickCreate?: false;
}

type OptionFieldKind = "singleOption" | "multiOption";

interface NoKindSettings {
  role?: never;
  list?: never;
  time?: never;
  min?: never;
  max?: never;
  target?: never;
  several?: never;
}

type SettingsFor<Allowed> = Omit<NoKindSettings, keyof Allowed> & Allowed;

// A relation field points at records of one type (`target` is an entity slug) and is custom only: `defineEntityType`
// refuses it, since a built-in relation would need columns and a delete rule of its own.
// Built-in fields name a built-in list (`List` = OptionListSlug, see defineEntityType); custom ones may name a user list.
export type FieldDefinition<Key extends string = string, List extends OptionListRef = OptionListRef> =
  | (FieldBase<Key> & SettingsFor<{ kind: "date"; role?: DateRole; time?: boolean }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "number"; min?: number; max?: number }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "singleOption"; list: List }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "multiOption"; list: List }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "labeledValues"; list: OptionListSlug }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "relation"; target: string; several: boolean }>)
  | (FieldBase<Key> &
      SettingsFor<{ kind: Exclude<FieldKind, "date" | "number" | OptionFieldKind | "labeledValues" | "relation"> }>);

// The kinds a field can be declared with; every per-kind part covers exactly these.
export type DeclaredFieldKind = FieldDefinition["kind"];
export type FieldOfKind<K extends DeclaredFieldKind> = FieldDefinition & { kind: K };

export interface EntityLabels {
  singular: string;
  plural: string;
}

export interface EntityCapabilities {
  taggable: boolean;
  linkable: boolean;
  inNav: boolean;
}

// Where a record's page shows each field: the title field as its name, `facts` on the line under the name, `notes`
// (a rich-text field) in the box below, and every other field in the fields card, in declared order.
export interface RecordPagePlacement<Key extends string = string> {
  facts: readonly Key[];
  notes?: Key;
}

export interface EntityType<Slug extends string = string, Key extends string = string> {
  slug: Slug;
  labels: EntityLabels;
  titleField: NoInfer<Key>;
  fields: readonly FieldDefinition<Key>[];
  searchable: readonly NoInfer<Key>[];
  recordPage: RecordPagePlacement<NoInfer<Key>>;
  capabilities: EntityCapabilities;
}

export function defineEntityType<const Slug extends string, const Key extends string>(
  type: EntityType<Slug, Key> & { fields: readonly Exclude<FieldDefinition<Key, OptionListSlug>, { kind: "relation" }>[] },
): EntityType<Slug, Key> {
  return type;
}

export type EntitySlugOf<Types extends readonly EntityType[]> = Types[number]["slug"];
