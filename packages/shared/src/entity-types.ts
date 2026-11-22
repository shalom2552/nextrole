import type { Noun } from "./copy/terms.js";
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
  | "salary";

export type DateRole = "start" | "end" | "due";

interface FieldBase<Key extends string> {
  key: Key;
  label: string;
  placeholder?: string;
  required?: true;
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

export type FieldDefinition<Key extends string = string, List extends OptionListRef = OptionListRef> =
  | (FieldBase<Key> & SettingsFor<{ kind: "date"; role?: DateRole; time?: boolean }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "number"; min?: number; max?: number }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "singleOption"; list: List }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "multiOption"; list: List }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "relation"; target: string; several: boolean }>)
  | (FieldBase<Key> &
      SettingsFor<{ kind: Exclude<FieldKind, "date" | "number" | OptionFieldKind | "relation"> }>);

type BuiltInField<Key extends string> =
  | Exclude<FieldDefinition<Key, OptionListSlug>, { kind: "relation" }>
  | (FieldDefinition<Key, OptionListSlug> & { kind: "relation"; several: false });

export type DeclaredFieldKind = FieldDefinition["kind"];
export type FieldOfKind<K extends DeclaredFieldKind> = FieldDefinition & { kind: K };

export interface EntityCapabilities {
  taggable: boolean;
  linkable: boolean;
  inNav: boolean;
}

export interface RecordPagePlacement<Key extends string = string> {
  facts: readonly Key[];
  notes?: Key;
}

export interface EntityType<Slug extends string = string, Key extends string = string> {
  slug: Slug;
  labels: Noun;
  titleField: NoInfer<Key>;
  fields: readonly FieldDefinition<Key>[];
  searchable: readonly NoInfer<Key>[];
  recordPage: RecordPagePlacement<NoInfer<Key>>;
  capabilities: EntityCapabilities;
  duplicate?: { reset: readonly NoInfer<Key>[] };
  subtitleField?: NoInfer<Key>;
  list?: { sort?: { field: string; direction: "asc" | "desc" }; kanban?: NoInfer<Key> };
}

export function defineEntityType<const Slug extends string, const Key extends string>(
  type: EntityType<Slug, Key> & { fields: readonly BuiltInField<Key>[] },
): EntityType<Slug, Key> {
  return type;
}

export function titleFieldOf(type: EntityType): FieldDefinition | undefined {
  return type.fields.find((field) => field.key === type.titleField);
}

export function namedByText(type: EntityType): boolean {
  return titleFieldOf(type)?.kind === "text";
}

export function isRequiredField(type: EntityType, field: FieldDefinition): boolean {
  return field.required === true || field.key === type.titleField;
}

export type EntitySlugOf<Types extends readonly EntityType[]> = Types[number]["slug"];
