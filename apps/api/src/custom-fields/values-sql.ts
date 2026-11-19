import { emptyValues } from "@nextrole/shared";
import { type SQL, sql } from "drizzle-orm";

// SQL on custom values. A record's `custom` JSONB holds each field's value under the field's id: one option or record
// id as a string, several as an array. Each fragment names the bare `custom` column of the one records table in its
// statement. Raw updates that use them keep updatedAt: the field or what it points at changed, not the record.

const key = (fieldId: string) => sql`${fieldId}::text`;

const emptyJson = sql.join(
  emptyValues.map((value) => sql`${JSON.stringify(value)}::jsonb`),
  sql`, `,
);

export const hasValue = (fieldId: string): SQL => sql`custom ? ${key(fieldId)}`;

// A value that is not empty and, where it names options or records (`known`, a query of their ids as text), names
// one that exists: an undo by id can put back one that is gone, which reads as empty.
export const isFilled = (fieldId: string, known?: SQL): SQL =>
  known === undefined
    ? sql`(custom ? ${key(fieldId)} AND custom -> ${key(fieldId)} NOT IN (${emptyJson}))`
    : sql`(custom -> ${key(fieldId)} ?| ARRAY(${known}))`;

export const storedValue = (fieldId: string): SQL => sql`custom -> ${key(fieldId)}`;

const texts = (ids: readonly string[]): SQL =>
  sql`ARRAY[${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )}]::text[]`;

// Whether the value holds `id`, or any of `ids`, alone or among several: `?` and `?|` match a string as they do an
// array element.
export const holds = (fieldId: string, id: string | readonly string[]): SQL =>
  typeof id === "string" ? sql`custom -> ${key(fieldId)} ? ${id}::text` : sql`custom -> ${key(fieldId)} ?| ${texts(id)}`;

export const without = (fieldId: string): SQL => sql`custom - ${key(fieldId)}`;

export const withValue = (fieldId: string, value: unknown): SQL =>
  sql`jsonb_set(custom, ARRAY[${key(fieldId)}], ${JSON.stringify(value)}::jsonb)`;

// The two below read each row's shape rather than the field's Allow multiple: an undo of that setting can leave a
// value of the other shape, and the array forms fail on a lone id. CASE, unlike AND, tests its branches in order.
const isArray = (fieldId: string): SQL => sql`jsonb_typeof(custom -> ${key(fieldId)}) = 'array'`;

// The value without `id` (or any of `ids`), on a row whose value holds it; a value left empty goes, since an empty
// value is no key.
export function stripped(fieldId: string, id: string | readonly string[]): SQL {
  const rest = sql`(custom -> ${key(fieldId)}) - ${typeof id === "string" ? sql`${id}::text` : texts(id)}`;
  return sql`CASE WHEN NOT ${isArray(fieldId)} THEN ${without(fieldId)} WHEN ${rest} = '[]'::jsonb THEN ${without(fieldId)} ELSE jsonb_set(custom, ARRAY[${key(fieldId)}], ${rest}) END`;
}

// The value with `from` swapped for `to`, on a row whose value holds `from`; several keep their order and hold `to`
// once.
export function replaced(fieldId: string, from: string, to: string): SQL {
  const swapped = sql`(SELECT jsonb_agg(picked ORDER BY first) FROM (
      SELECT picked, min(ord) AS first FROM (
        SELECT CASE WHEN e.value = ${from}::text THEN ${to}::text ELSE e.value END AS picked, e.ord
        FROM jsonb_array_elements_text(custom -> ${key(fieldId)}) WITH ORDINALITY AS e(value, ord)
      ) AS mapped GROUP BY picked
    ) AS grouped)`;
  return sql`jsonb_set(custom, ARRAY[${key(fieldId)}], CASE WHEN ${isArray(fieldId)} THEN ${swapped} ELSE to_jsonb(${to}::text) END)`;
}

// A record write's new `custom`: `cleared` fields dropped, `set` ones written.
export function merged(set: Readonly<Record<string, unknown>>, cleared: readonly string[]): SQL {
  const kept = cleared.reduce<SQL>((current, fieldId) => sql`(${current} - ${key(fieldId)})`, sql`custom`);
  return sql`${kept} || ${JSON.stringify(set)}::jsonb`;
}
