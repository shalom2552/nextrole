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
}

type OptionFieldKind = "singleOption" | "multiOption";

// A relation needs its target type, which the relation picker ticket (#12) adds as its own variant, so a relation
// field cannot be declared before then.
export type FieldDefinition<Key extends string = string> =
  | (FieldBase<Key> & { kind: "date"; role?: DateRole; time?: boolean; list?: never })
  | (FieldBase<Key> & { kind: "singleOption"; list: OptionListSlug; role?: never; time?: never })
  | (FieldBase<Key> & { kind: "multiOption"; list: OptionListSlug; role?: never; time?: never })
  | (FieldBase<Key> & { kind: "labeledValues"; list: OptionListSlug; role?: never; time?: never })
  | (FieldBase<Key> & {
      kind: Exclude<FieldKind, "date" | OptionFieldKind | "labeledValues" | "relation">;
      role?: never;
      list?: never;
      time?: never;
    });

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
  type: EntityType<Slug, Key>,
): EntityType<Slug, Key> {
  return type;
}

export type EntitySlugOf<Types extends readonly EntityType[]> = Types[number]["slug"];
