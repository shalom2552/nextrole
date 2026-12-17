import { copy } from "../copy/index.js";
import { type EntityType, type FieldDefinition, isRequiredField, isStoredField, titleFieldOf } from "../entity-types.js";
import type { OptionListDefinition } from "../option-lists/definition.js";
import { isBuiltInList, optionListDefinition } from "../option-lists/registry.js";
import { type FieldsResult, failFields, isRecord } from "../parse.js";
import type { EntitySlug } from "../registry.js";
import { dayTimeAt, holdsDayTime } from "./day-time.js";
import { emptyFieldValue, hasStartingValue, isEmptyValue, parseFieldValue } from "./values.js";

export type EntityValues = Record<string, unknown>;

export interface RelatedRecord {
  id: string;
  title: string;
  oneLine: string;
  archived: boolean;
}

export interface EntityRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  values: EntityValues;
  related?: Record<string, RelatedRecord>;
}

export interface RecordHit {
  type: string;
  record: EntityRecord;
  named: boolean;
}

export function withImplied(type: EntityType, values: EntityValues): EntityValues {
  const implied = type.implies?.(values);
  return implied && Object.keys(implied).length > 0 ? { ...values, ...implied } : values;
}

export function emptyEntityValues(type: EntityType): EntityValues {
  return Object.fromEntries(type.fields.map((field) => [field.key, emptyFieldValue(field)]));
}

export interface EntityReferences {
  removedFrom: number;
  deleted: { type: EntitySlug; count: number }[];
}

export function entityTitle(type: EntityType, record: Pick<EntityRecord, "values" | "related">): string {
  const derive = type.derived?.[type.titleField];
  if (derive) return String(derive(record) ?? "");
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

export function subtitleFieldOf(type: EntityType): FieldDefinition | undefined {
  return type.fields.find((candidate) => candidate.key === (type.subtitleField ?? type.recordPage.facts[0]));
}

export function recordIdentity(type: EntityType, record: Pick<EntityRecord, "values" | "related"> & KnownNames): RecordIdentity {
  const title = record.title ?? entityTitle(type, record);
  const field = subtitleFieldOf(type);
  const value = field && record.values[field.key];
  const subtitle = field && !isEmptyValue(value) ? { field, value } : null;
  const ownText = subtitle && subtitle.field.kind !== "singleOption" && subtitle.field.kind !== "multiOption" && typeof subtitle.value === "string" ? subtitle.value : "";
  const dated = field?.kind === "date" || field?.kind === "reminder";
  const tail = type.subtitleField === undefined || dated ? "" : record.subtitleText !== undefined ? (record.subtitleText ?? "") : ownText;
  return { title, subtitle, oneLine: tail ? `${title}${copy.common.separator}${tail}` : title };
}

export function relatedRecord(type: EntityType, record: Pick<EntityRecord, "id" | "values" | "related"> & Partial<Pick<EntityRecord, "archivedAt">> & KnownNames): RelatedRecord {
  const { title, oneLine } = recordIdentity(type, record);
  return { id: record.id, title, oneLine, archived: (record.archivedAt ?? null) !== null };
}

export function initialListOf(field: FieldDefinition): OptionListDefinition | undefined {
  if (field.kind !== "singleOption" || !field.required || !isBuiltInList(field.list)) return undefined;
  const definition = optionListDefinition(field.list);
  return definition.initial ? definition : undefined;
}

export function duplicateValues(type: EntityType, values: EntityValues): EntityValues {
  const reset: readonly string[] = type.duplicate?.reset ?? [];
  const computed = type.fields.filter((field) => !isStoredField(field)).map((field) => field.key);
  return Object.fromEntries(Object.entries(values).filter(([key]) => !reset.includes(key) && !computed.includes(key)));
}

function startsFilled(field: FieldDefinition): boolean {
  return initialListOf(field) !== undefined || hasStartingValue(field);
}

export function leavesNoneOf(type: EntityType, values: EntityValues): boolean {
  return type.atLeastOne?.keys.every((key) => isEmptyValue(values[key])) === true;
}

export function linkRuleErrors(type: EntityType, values: EntityValues, sent?: EntityValues): Record<string, string> {
  const rule = type.atLeastOne;
  if (!rule || !leavesNoneOf(type, values)) return {};
  const at = sent ? rule.keys.filter((key) => Object.hasOwn(sent, key) && isEmptyValue(sent[key])) : rule.keys.slice(0, 1);
  return Object.fromEntries(at.map((key) => [key, rule.message]));
}

const instantOf = (field: FieldDefinition, value: unknown) => Date.parse((holdsDayTime(field) ? dayTimeAt(value) : typeof value === "string" ? value : null) ?? "");

export function endBeforeStartErrors(type: EntityType, values: EntityValues): Record<string, string> {
  const start = type.fields.find((field) => field.role === "start");
  const end = type.fields.find((field) => field.role === "end");
  if (!start || !end) return {};
  const from = instantOf(start, values[start.key]);
  const to = instantOf(end, values[end.key]);
  return Number.isNaN(from) || Number.isNaN(to) || to > from ? {} : { [end.key]: copy.server.records.endAfterStartError(end.label, start.label) };
}

export type EntityWriteMode = "create" | "update";

export function parseEntityValues(type: EntityType, input: unknown, mode: EntityWriteMode): FieldsResult<EntityValues> {
  if (!isRecord(input)) return { ok: false, message: copy.fields.errors.recordMustBeObject, errors: {} };

  const computed = type.fields.filter((field) => !isStoredField(field));
  const errors: Record<string, string> = {};
  for (const field of computed) if (!isEmptyValue(input[field.key])) errors[field.key] = copy.fields.value.computed(field.label);
  const written = type.fields.filter(isStoredField);
  const writable = Object.fromEntries(Object.entries(input).filter(([key]) => !computed.some((field) => field.key === key)));
  const parsed = parseFields(written, writable, mode, (field) => isRequiredField(type, field) && !(mode === "create" && startsFilled(field)));
  Object.assign(errors, parsed.errors);
  if (mode === "create") for (const [key, message] of Object.entries(linkRuleErrors(type, parsed.value))) errors[key] ??= message;
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: parsed.value };
}

interface ParsedFields {
  value: EntityValues;
  errors: Record<string, string>;
}

export function parseFields(fields: readonly FieldDefinition[], input: Record<string, unknown>, mode: EntityWriteMode, required: (field: FieldDefinition) => boolean): ParsedFields {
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
