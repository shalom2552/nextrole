import { emptyValues } from "@nextrole/shared";
import { type SQL, sql } from "drizzle-orm";
import { idList } from "../db/references.js";

const key = (fieldId: string) => sql`${fieldId}::text`;

const emptyJson = sql.join(
  emptyValues.map((value) => sql`${JSON.stringify(value)}::jsonb`),
  sql`, `,
);

export const hasValue = (fieldId: string): SQL => sql`custom ? ${key(fieldId)}`;

export const isFilled = (fieldId: string, known?: SQL): SQL =>
  known === undefined
    ? sql`(custom ? ${key(fieldId)} AND custom -> ${key(fieldId)} NOT IN (${emptyJson}))`
    : sql`(custom -> ${key(fieldId)} ?| ARRAY(${known}))`;

export const storedValue = (fieldId: string): SQL => sql`custom -> ${key(fieldId)}`;

const texts = (ids: readonly string[]): SQL => sql`ARRAY[${idList(ids)}]::text[]`;

export const holds = (fieldId: string, ids: readonly string[]): SQL => sql`custom -> ${key(fieldId)} ?| ${texts(ids)}`;

export const without = (fieldId: string): SQL => sql`custom - ${key(fieldId)}`;

export const withValue = (fieldId: string, value: unknown): SQL =>
  sql`jsonb_set(custom, ARRAY[${key(fieldId)}], ${JSON.stringify(value)}::jsonb)`;

const isArray = (fieldId: string): SQL => sql`jsonb_typeof(custom -> ${key(fieldId)}) = 'array'`;

export function stripped(fieldId: string, ids: readonly string[]): SQL {
  const rest = sql`(custom -> ${key(fieldId)}) - ${texts(ids)}`;
  return sql`CASE WHEN NOT ${isArray(fieldId)} THEN ${without(fieldId)} WHEN ${rest} = '[]'::jsonb THEN ${without(fieldId)} ELSE jsonb_set(custom, ARRAY[${key(fieldId)}], ${rest}) END`;
}

export function replaced(fieldId: string, from: string, to: string): SQL {
  const swapped = sql`(SELECT jsonb_agg(picked ORDER BY first) FROM (
      SELECT picked, min(ord) AS first FROM (
        SELECT CASE WHEN e.value = ${from}::text THEN ${to}::text ELSE e.value END AS picked, e.ord
        FROM jsonb_array_elements_text(custom -> ${key(fieldId)}) WITH ORDINALITY AS e(value, ord)
      ) AS mapped GROUP BY picked
    ) AS grouped)`;
  return sql`jsonb_set(custom, ARRAY[${key(fieldId)}], CASE WHEN ${isArray(fieldId)} THEN ${swapped} ELSE to_jsonb(${to}::text) END)`;
}

export function merged(set: Readonly<Record<string, unknown>>, cleared: readonly string[]): SQL {
  const kept = cleared.reduce<SQL>((current, fieldId) => sql`(${current} - ${key(fieldId)})`, sql`custom`);
  return sql`${kept} || ${JSON.stringify(set)}::jsonb`;
}
