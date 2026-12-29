import type { Noun } from "./copy/terms.js";
import type { FixedListSlug } from "./fixed-lists.js";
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
  | "recordLinks"
  | "salary"
  | "followUp"
  | "reminder"
  | "fixedOption";

type DateRole = "start" | "end" | "due";

interface FieldBase<Key extends string> {
  key: Key;
  label: string;
  placeholder?: string;
  noValue?: string;
  required?: true;
  computed?: true;
  internal?: true;
  calendarNoun?: Noun;
}

type OptionFieldKind = "singleOption" | "multiOption";

interface NoKindSettings {
  role?: never;
  list?: never;
  time?: never;
  min?: never;
  max?: never;
  whole?: never;
  target?: never;
  several?: never;
  fixedList?: never;
  initial?: never;
  dayOnly?: never;
  allDay?: never;
  rings?: never;
  cascade?: never;
}

type SettingsFor<Allowed> = Omit<NoKindSettings, keyof Allowed> & Allowed;

export type FieldDefinition<Key extends string = string, List extends OptionListRef = OptionListRef> =
  | (FieldBase<Key> & SettingsFor<{ kind: "date"; role?: DateRole; time?: boolean; initial?: "now"; dayOnly?: true }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "number"; min?: number; max?: number; whole?: true }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "singleOption"; list: List }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "multiOption"; list: List }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "relation"; target: string; several: boolean; cascade?: true }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "fixedOption"; fixedList: FixedListSlug }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "followUp"; role?: DateRole }>)
  | (FieldBase<Key> & SettingsFor<{ kind: "reminder"; role?: DateRole; allDay?: true; rings?: "timed" | "always"; done?: DoneRule }>)
  | (FieldBase<Key> & SettingsFor<{ kind: Exclude<FieldKind, "date" | "number" | OptionFieldKind | "relation" | "fixedOption" | "followUp" | "reminder"> }>);

type BuiltInField<Key extends string> = FieldDefinition<Key, OptionListSlug>;

export type DeclaredFieldKind = FieldDefinition["kind"];
export type FieldOfKind<K extends DeclaredFieldKind> = FieldDefinition & { kind: K };

interface EntityCapabilities {
  taggable: boolean;
  linkable: boolean;
  inNav: boolean;
  savedViews: boolean;
}

interface RecordPagePlacement<Key extends string = string> {
  facts: readonly Key[];
  switches?: readonly Key[];
  hidden?: readonly Key[];
  appliesWhen?: Partial<Record<Key, (values: Readonly<Record<string, unknown>>) => boolean>>;
  shownWhen?: Partial<Record<Key, (values: Readonly<Record<string, unknown>>) => boolean>>;
  notes?: Key;
  document?: boolean;
  notesTint?: Key;
  fieldCards?: readonly Key[];
  panelCards?: readonly Key[];
}

export interface DerivedFrom {
  values: Readonly<Record<string, unknown>>;
  related?: Readonly<Record<string, { title: string; oneLine: string }>>;
}

type Derive = (record: DerivedFrom) => unknown;

interface AtLeastOne<Key extends string = string> {
  keys: readonly Key[];
  message: string;
}

export interface DoneRule<Key extends string = string> {
  reads: readonly Key[];
  is: (values: Readonly<Record<string, unknown>>) => boolean;
  keepsDay?: true;
}

export interface SeriesFields<Key extends string = string> {
  link: Key;
  day: Key;
  skipped: Key;
  routine: Key;
  remind: Key;
  notes: Key;
  notesCleared: Key;
  whole: readonly Key[];
}

export const doneOf = (rule: DoneRule | undefined) => rule && ((record: { values: Readonly<Record<string, unknown>> }) => rule.is(record.values));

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
  list?: { sort?: { field: string; direction: "asc" | "desc" }; kanban?: NoInfer<Key>; cardFields?: readonly NoInfer<Key>[]; columnsOff?: readonly NoInfer<Key>[] };
  atLeastOne?: AtLeastOne<NoInfer<Key>>;
  derived?: Readonly<Partial<Record<NoInfer<Key>, Derive>>>;
  done?: DoneRule<NoInfer<Key>>;
  series?: SeriesFields<NoInfer<Key>>;
  implies?: (written: Readonly<Record<string, unknown>>) => Readonly<Record<string, unknown>>;
  editLabel?: (written: Readonly<Record<string, unknown>>, name: string, before: Readonly<Record<string, unknown>>) => string | undefined;
  bulkLabel?: (written: Readonly<Record<string, unknown>>, n: number) => string | undefined;
}

export function defineEntityType<const Slug extends string, const Key extends string>(type: EntityType<Slug, Key> & { fields: readonly BuiltInField<Key>[] }): EntityType<Slug, Key> {
  const { done } = type;
  if (!done) return type;
  return { ...type, fields: type.fields.map((field) => (field.kind === "reminder" ? { ...field, done } : field)) };
}

export function titleFieldOf(type: EntityType): FieldDefinition | undefined {
  return type.fields.find((field) => field.key === type.titleField);
}

export function namedByText(type: EntityType): boolean {
  const title = titleFieldOf(type);
  return title?.kind === "text" && isStoredField(title);
}

export function managedFields(type: EntityType): readonly FieldDefinition[] {
  return type.fields.filter((field) => field.internal !== true);
}

export function isStoredField(field: FieldDefinition): boolean {
  return field.computed !== true;
}

export function isRequiredField(type: EntityType, field: FieldDefinition): boolean {
  return isStoredField(field) && (field.required === true || field.key === type.titleField);
}

export type EntitySlugOf<Types extends readonly EntityType[]> = Types[number]["slug"];
