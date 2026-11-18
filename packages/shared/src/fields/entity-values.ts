import { type EntityType, type FieldDefinition, isRequiredField, titleFieldOf } from "../entity-types.js";
import type { OptionListDefinition } from "../option-lists/definition.js";
import { isBuiltInList, optionListDefinition } from "../option-lists/registry.js";
import { type FieldsResult, failFields, isRecord } from "../parse.js";
import type { EntitySlug } from "../registry.js";
import { emptyFieldValue, isEmptyValue, parseFieldValue } from "./values.js";

export type EntityValues = Record<string, unknown>;

// A record a relation field points at, as much as a chip needs.
export interface RelatedRecord {
  id: string;
  title: string;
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

export function nameLead(type: EntityType, values: EntityValues): string | undefined {
  const lead = type.nameLead === undefined ? undefined : values[type.nameLead];
  return typeof lead === "string" && lead !== "" ? lead : undefined;
}

// The one name of a record told apart from others with its title: "Engineer, Acme" for an Application.
export function recordName(type: EntityType, record: Pick<EntityRecord, "values" | "related">): string {
  const title = entityTitle(type, record);
  const lead = nameLead(type, record.values);
  return lead ? `${lead}, ${title}` : title;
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

export interface RecordSubtitle {
  field: FieldDefinition;
  value: unknown;
}

// The line under a record's title where it is listed as a pick or a link: its name's lead (an Application's role, which
// tells two at one Organization apart), else its first record-page fact. Each app turns the value into text its own way
// (option names, formatting), so only the field and value are shared.
export function recordSubtitle(type: EntityType, values: EntityValues): RecordSubtitle | null {
  const key = type.nameLead ?? type.recordPage.facts[0];
  const field = type.fields.find((candidate) => candidate.key === key);
  if (!field) return null;
  const value = values[field.key];
  return isEmptyValue(value) ? null : { field, value };
}

// "create" fills fields left out with their empty value; "update" holds only the fields named. A required field left
// empty on create is kept empty only when it starts on its list's initial option, which the api fills in.
export type EntityWriteMode = "create" | "update";

export function parseEntityValues(type: EntityType, input: unknown, mode: EntityWriteMode): FieldsResult<EntityValues> {
  if (!isRecord(input)) return { ok: false, message: "A record must be an object.", errors: {} };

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
    else if (required(field) && isEmptyValue(parsed.value)) errors[field.key] = `${field.label} is required.`;
    else value[field.key] = parsed.value;
  }
  for (const key of Object.keys(input)) {
    if (!fields.some((field) => field.key === key)) errors[key] = `Unknown field: ${key}.`;
  }
  return { value, errors };
}
