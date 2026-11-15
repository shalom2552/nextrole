import type { EntityType, FieldDefinition } from "../entity-types.js";
import { isRecord } from "../parse.js";
import { emptyFieldValue, parseFieldValue } from "./values.js";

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

export function entityTitle(type: EntityType, values: EntityValues): string {
  return String(values[type.titleField] ?? "");
}

export interface RecordSubtitle {
  field: FieldDefinition;
  value: unknown;
}

// The line under a record's title where it is listed as a pick or a link: its first record-page fact. Each app turns
// the value into text its own way (option names, formatting), so only the field and value are shared.
export function recordSubtitle(type: EntityType, values: EntityValues): RecordSubtitle | null {
  const key = type.recordPage.facts[0];
  const field = type.fields.find((candidate) => candidate.key === key);
  if (!field) return null;
  const value = values[field.key];
  const empty = value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  return empty ? null : { field, value };
}

// "create" fills fields left out with their empty value; "update" holds only the fields named.
export type EntityWriteMode = "create" | "update";

export type EntityValuesResult =
  | { ok: true; value: EntityValues }
  | { ok: false; message: string; errors: Partial<Record<string, string>> };

export function parseEntityValues(type: EntityType, input: unknown, mode: EntityWriteMode): EntityValuesResult {
  if (!isRecord(input)) return { ok: false, message: "A record must be an object.", errors: {} };

  const value: EntityValues = {};
  const errors: Record<string, string> = {};
  for (const field of type.fields) {
    if (mode === "update" && !Object.hasOwn(input, field.key)) continue;
    const parsed = parseFieldValue(field, input[field.key]);
    if (!parsed.ok) errors[field.key] = parsed.message;
    else if (field.key === type.titleField && parsed.value === null) errors[field.key] = `${field.label} is required.`;
    else value[field.key] = parsed.value;
  }
  for (const key of Object.keys(input)) {
    if (!type.fields.some((field) => field.key === key)) errors[key] = `Unknown field: ${key}.`;
  }

  const messages = Object.values(errors);
  if (messages.length > 0) return { ok: false, message: messages.join(" "), errors };
  return { ok: true, value };
}
