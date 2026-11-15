import { emptyValues } from "@jobtracker/shared";
import { type SQL, sql } from "drizzle-orm";

// SQL on custom values. A record's `custom` JSONB holds each field's value under the field's id: one option or record
// id as a string, several as an array. Each fragment names the bare `custom` column of the one records table in its
// statement. Raw updates that use them keep updatedAt: the field or what it points at changed, not the record.

export interface CustomField {
  id: string;
  several: boolean;
}

const key = (fieldId: string) => sql`${fieldId}::text`;

const emptyJson = sql.join(
  emptyValues.map((value) => sql`${JSON.stringify(value)}::jsonb`),
  sql`, `,
);

export const hasValue = (fieldId: string): SQL => sql`custom ? ${key(fieldId)}`;

export const isFilled = (fieldId: string): SQL => sql`(custom ? ${key(fieldId)} AND custom -> ${key(fieldId)} NOT IN (${emptyJson}))`;

export const storedValue = (fieldId: string): SQL => sql`custom -> ${key(fieldId)}`;

// Whether the value holds `id`, alone or among several: `?` matches a string as it does an array element.
export const holds = (fieldId: string, id: string): SQL => sql`custom -> ${key(fieldId)} ? ${id}::text`;

export const without = (fieldId: string): SQL => sql`custom - ${key(fieldId)}`;

export const withValue = (fieldId: string, value: unknown): SQL =>
  sql`jsonb_set(custom, ARRAY[${key(fieldId)}], ${JSON.stringify(value)}::jsonb)`;

// The value without `id`; a value left empty goes, since an empty value is no key at all.
export function stripped(field: CustomField, id: string): SQL {
  if (!field.several) return without(field.id);
  const rest = sql`(custom -> ${key(field.id)}) - ${id}::text`;
  return sql`CASE WHEN ${rest} = '[]'::jsonb THEN ${without(field.id)} ELSE jsonb_set(custom, ARRAY[${key(field.id)}], ${rest}) END`;
}

// The value with `from` swapped for `to`; several keep their order and hold `to` once.
export function replaced(field: CustomField, from: string, to: string): SQL {
  if (!field.several) return sql`jsonb_set(custom, ARRAY[${key(field.id)}], to_jsonb(${to}::text))`;
  const swapped = sql`(SELECT jsonb_agg(picked ORDER BY first) FROM (
      SELECT picked, min(ord) AS first FROM (
        SELECT CASE WHEN e.value = ${from}::text THEN ${to}::text ELSE e.value END AS picked, e.ord
        FROM jsonb_array_elements_text(custom -> ${key(field.id)}) WITH ORDINALITY AS e(value, ord)
      ) AS mapped GROUP BY picked
    ) AS grouped)`;
  return sql`jsonb_set(custom, ARRAY[${key(field.id)}], ${swapped})`;
}

// A record write's new `custom`: `cleared` fields dropped, `set` ones written.
export function merged(set: Readonly<Record<string, unknown>>, cleared: readonly string[]): SQL {
  const kept = cleared.reduce<SQL>((current, fieldId) => sql`(${current} - ${key(fieldId)})`, sql`custom`);
  return sql`${kept} || ${JSON.stringify(set)}::jsonb`;
}
