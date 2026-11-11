import type { EntityType } from "../entity-types.js";
import { isRecord } from "../parse.js";
import { emptyFieldValue, parseFieldValue } from "./values.js";

export type EntityValues = Record<string, unknown>;

// One record as the api sends it. `values` holds every field by key, in its wire form (rich text as its document).
export interface EntityRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  values: EntityValues;
}

export function emptyEntityValues(type: EntityType): EntityValues {
  return Object.fromEntries(type.fields.map((field) => [field.key, emptyFieldValue(field)]));
}

export function entityTitle(type: EntityType, values: EntityValues): string {
  return String(values[type.titleField] ?? "");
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
