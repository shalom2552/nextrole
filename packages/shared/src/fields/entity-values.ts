import { copy } from "../copy/index.js";
import { type EntityType, type FieldDefinition, isRequiredField, titleFieldOf } from "../entity-types.js";
import type { OptionListDefinition } from "../option-lists/definition.js";
import { isBuiltInList, optionListDefinition } from "../option-lists/registry.js";
import { type FieldsResult, failFields, isRecord } from "../parse.js";
import type { EntitySlug } from "../registry.js";
import { emptyFieldValue, isEmptyValue, parseFieldValue } from "./values.js";

export type EntityValues = Record<string, unknown>;

// A record a relation field points at, as much as a chip needs: its title, and its one-line name (`recordIdentity`).
export interface RelatedRecord {
  id: string;
  title: string;
  oneLine: string;
}

// One record as the api sends it. `values` holds every field by key, in its wire form (rich text as its document;
// a relation as the id or ids it points at). `related` names those records by id; it is left out when there are none.
export interface EntityRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  values: EntityValues;
  related?: Record<string, RelatedRecord>;
}

export function emptyEntityValues(type: EntityType): EntityValues {
  return Object.fromEntries(type.fields.map((field) => [field.key, emptyFieldValue(field)]));
}

export interface EntityReferences {
  removedFrom: number;
  deleted: { type: EntitySlug; count: number }[];
}

// A title held by a relation is the related record's title.
export function entityTitle(type: EntityType, record: Pick<EntityRecord, "values" | "related">): string {
  const value = record.values[type.titleField];
  const field = titleFieldOf(type);
  if (field?.kind === "relation") return typeof value === "string" ? (record.related?.[value]?.title ?? "") : "";
  return String(value ?? "");
}

export interface RecordSubtitle {
  field: FieldDefinition;
  value: unknown;
}

// How a record is named on every screen, so no screen builds the text itself. `title` is the header's big text and a
// row's first line. `subtitle` is the line under it: an Application's Role (`subtitleField`), else the type's first
// record-page fact (a Kind); each app words an option its own way, so only the field and value are shared. `oneLine` is
// the whole name where one line must hold it (tab, toast, delete question, sheet title, @mention, chip, table cell):
// "Acme · Engineer", the Organization first, so a long role is what gets cut.
export interface RecordIdentity {
  title: string;
  subtitle: RecordSubtitle | null;
  oneLine: string;
}

// `title` and `subtitleText` are for a caller that read them already (the api reads a related record's title in SQL). An
// option subtitle holds an id, so only a caller that looked up its name can end the one-line name with it.
export interface KnownNames {
  title?: string;
  subtitleText?: string | null;
}

export function recordIdentity(type: EntityType, record: Pick<EntityRecord, "values" | "related"> & KnownNames): RecordIdentity {
  const title = record.title ?? entityTitle(type, record);
  const field = type.fields.find((candidate) => candidate.key === (type.subtitleField ?? type.recordPage.facts[0]));
  const value = field && record.values[field.key];
  const subtitle = field && !isEmptyValue(value) ? { field, value } : null;
  const ownText = subtitle && subtitle.field.kind !== "singleOption" && subtitle.field.kind !== "multiOption" && typeof subtitle.value === "string" ? subtitle.value : "";
  const tail = type.subtitleField === undefined ? "" : record.subtitleText !== undefined ? (record.subtitleText ?? "") : ownText;
  return { title, subtitle, oneLine: tail ? `${title} · ${tail}` : title };
}

// A record as a relation value pointing at it holds it.
export function relatedRecord(type: EntityType, record: Pick<EntityRecord, "id" | "values" | "related"> & KnownNames): RelatedRecord {
  const { title, oneLine } = recordIdentity(type, record);
  return { id: record.id, title, oneLine };
}

// The built-in list whose `initial` option a required field takes when a create leaves it empty.
export function initialListOf(field: FieldDefinition): OptionListDefinition | undefined {
  if (field.kind !== "singleOption" || !field.required || !isBuiltInList(field.list)) return undefined;
  const definition = optionListDefinition(field.list);
  return definition.initial ? definition : undefined;
}

// A copy's create body: every value but the type's reset fields, which a create then fills with their default.
export function duplicateValues(type: EntityType, values: EntityValues): EntityValues {
  const reset: readonly string[] = type.duplicate?.reset ?? [];
  return Object.fromEntries(Object.entries(values).filter(([key]) => !reset.includes(key)));
}

// "create" fills fields left out with their empty value; "update" holds only the fields named. A required field left
// empty on create is kept empty only when it starts on its list's initial option, which the api fills in.
export type EntityWriteMode = "create" | "update";

export function parseEntityValues(type: EntityType, input: unknown, mode: EntityWriteMode): FieldsResult<EntityValues> {
  if (!isRecord(input)) return { ok: false, message: copy.fields.errors.recordMustBeObject, errors: {} };

  const { value, errors } = parseFields(type.fields, input, mode, (field) => isRequiredField(type, field) && !(mode === "create" && initialListOf(field)));
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value };
}

export interface ParsedFields {
  value: EntityValues;
  errors: Record<string, string>;
}

// Errors are returned, not failed, so a caller can add its own checks before it answers.
export function parseFields(
  fields: readonly FieldDefinition[],
  input: Record<string, unknown>,
  mode: EntityWriteMode,
  required: (field: FieldDefinition) => boolean,
): ParsedFields {
  const value: EntityValues = {};
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (mode === "update" && !Object.hasOwn(input, field.key)) continue;
    const parsed = parseFieldValue(field, input[field.key]);
    if (!parsed.ok) errors[field.key] = parsed.message;
    else if (required(field) && isEmptyValue(parsed.value)) errors[field.key] = copy.fields.value.required(field.label);
    else value[field.key] = parsed.value;
  }
  for (const key of Object.keys(input)) {
    if (!fields.some((field) => field.key === key)) errors[key] = copy.fields.errors.unknownField(key);
  }
  return { value, errors };
}
