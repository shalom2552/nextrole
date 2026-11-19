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

// `required` fields are never empty (the title always is one): a create that leaves one empty is refused unless its
// list starts records on an option (`initial`), and an update cannot clear it.
// `suggest` offers, while typing a text field, the values other records of the type already hold (an Application's Role).
interface FieldBase<Key extends string> {
  key: Key;
  label: string;
  placeholder?: string;
  required?: true;
  suggest?: true;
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

// A relation field points at records of one type (`target` is an entity slug). A built-in one holds a single record
// (see defineEntityType); several would need a link table.
// Built-in fields name a built-in list (`List` = OptionListSlug, see defineEntityType); custom ones may name a user list.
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
// (a rich-text field) in the box below, and every other field in the panel's Details, in declared order.
export interface RecordPagePlacement<Key extends string = string> {
  facts: readonly Key[];
  notes?: Key;
}

// `duplicate` lets a record be copied into a new one; the fields in `reset` take their create default instead.
export interface EntityType<Slug extends string = string, Key extends string = string> {
  slug: Slug;
  labels: EntityLabels;
  titleField: NoInfer<Key>;
  fields: readonly FieldDefinition<Key>[];
  searchable: readonly NoInfer<Key>[];
  recordPage: RecordPagePlacement<NoInfer<Key>>;
  capabilities: EntityCapabilities;
  duplicate?: { reset: readonly NoInfer<Key>[] };
  // A text field whose value is the line under the title (the subtitle), and follows it wherever one line must hold the
  // whole name (a toast, a sheet title, a mention), for a type whose title two records can share: an Application is
  // "Acme · Engineer".
  subtitleField?: NoInfer<Key>;
  // How its list opens on All when that is not by title A to Z. The sort may name a list field that is no field of the
  // type (`updatedAt`).
  list?: { sort?: { field: string; direction: "asc" | "desc" } };
}

export function defineEntityType<const Slug extends string, const Key extends string>(
  type: EntityType<Slug, Key> & { fields: readonly BuiltInField<Key>[] },
): EntityType<Slug, Key> {
  return type;
}

export function titleFieldOf(type: EntityType): FieldDefinition | undefined {
  return type.fields.find((field) => field.key === type.titleField);
}

// A record is made by name only where its title is typed text: one named by a relation has none to type.
export function namedByText(type: EntityType): boolean {
  return titleFieldOf(type)?.kind === "text";
}

export function isRequiredField(type: EntityType, field: FieldDefinition): boolean {
  return field.required === true || field.key === type.titleField;
}

export type EntitySlugOf<Types extends readonly EntityType[]> = Types[number]["slug"];
