import { copy } from "../copy/index.js";
import { type EntityType, type FieldDefinition, isRequiredField, titleFieldOf } from "../entity-types.js";
import type { OptionListDefinition } from "../option-lists/definition.js";
import { isBuiltInList, optionListDefinition } from "../option-lists/registry.js";
import { type FieldsResult, failFields, isRecord } from "../parse.js";
import type { EntitySlug } from "../registry.js";
import { emptyFieldValue, isEmptyValue, parseFieldValue } from "./values.js";

export type EntityValues = Record<string, unknown>;

export interface RelatedRecord {
  id: string;
  title: string;
  oneLine: string;
}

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

export interface RecordIdentity {
  title: string;
  subtitle: RecordSubtitle | null;
  oneLine: string;
}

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

export function relatedRecord(type: EntityType, record: Pick<EntityRecord, "id" | "values" | "related"> & KnownNames): RelatedRecord {
  const { title, oneLine } = recordIdentity(type, record);
  return { id: record.id, title, oneLine };
}

export function initialListOf(field: FieldDefinition): OptionListDefinition | undefined {
  if (field.kind !== "singleOption" || !field.required || !isBuiltInList(field.list)) return undefined;
  const definition = optionListDefinition(field.list);
  return definition.initial ? definition : undefined;
}

export function duplicateValues(type: EntityType, values: EntityValues): EntityValues {
  const reset: readonly string[] = type.duplicate?.reset ?? [];
  return Object.fromEntries(Object.entries(values).filter(([key]) => !reset.includes(key)));
}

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
