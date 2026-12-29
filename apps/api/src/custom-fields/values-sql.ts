import { emptyValues } from "@nextrole/shared";
import { type SQL, sql } from "drizzle-orm";
import { idList } from "../db/references.js";

const key = (fieldId: string) => sql`${fieldId}::text`;

const emptyJson = sql.join(
  emptyValues.map((value) => sql`${JSON.stringify(value)}::jsonb`),
  sql`, `,
);

export const hasValue = (fieldId: string): SQL => sql`custom ? ${key(fieldId)}`;

export type KnownIds = { options: SQL } | { records: SQL; id: SQL };

function holdsRecord(owner: SQL, fieldId: string, records: SQL, id: SQL): SQL {
  const value = sql`${owner}.custom -> ${key(fieldId)}`;
  const held = sql`jsonb_array_elements_text(CASE jsonb_typeof(${value}) WHEN 'array' THEN ${value} WHEN 'string' THEN jsonb_build_array(${value}) ELSE '[]'::jsonb END)`;
  const ids = sql`SELECT id FROM (SELECT held, CASE WHEN pg_input_is_valid(held, 'uuid') THEN held::uuid END AS id FROM ${held} AS held) AS ids WHERE id::text = held`;
  return sql`(${owner}.custom ? ${key(fieldId)} AND EXISTS (SELECT 1 FROM ${records} WHERE ${id} = ANY(ARRAY(${ids}))))`;
}

export const isFilled = (owner: SQL, fieldId: string, known?: KnownIds): SQL => {
  if (known === undefined) return sql`(${owner}.custom ? ${key(fieldId)} AND ${owner}.custom -> ${key(fieldId)} NOT IN (${emptyJson}))`;
  if ("options" in known) return sql`(${owner}.custom -> ${key(fieldId)} ?| ARRAY(${known.options}))`;
  return holdsRecord(owner, fieldId, known.records, known.id);
};

export const storedValue = (fieldId: string): SQL => sql`custom -> ${key(fieldId)}`;

const texts = (ids: readonly string[]): SQL => sql`ARRAY[${idList(ids)}]::text[]`;

export const holds = (fieldId: string, ids: readonly string[]): SQL => sql`custom -> ${key(fieldId)} ?| ${texts(ids)}`;

export const without = (fieldId: string): SQL => sql`custom - ${key(fieldId)}`;

export const withValue = (fieldId: string, value: SQL): SQL => sql`jsonb_set(custom, ARRAY[${key(fieldId)}], ${value})`;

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

export const emptiedWhere = (fieldId: string, option: string, from: SQL): SQL => sql`CASE WHEN custom -> ${key(fieldId)} = to_jsonb(${option}::text) THEN (${from}) - ${key(fieldId)} ELSE ${from} END`;

export function merged(set: Readonly<Record<string, unknown>>, cleared: readonly string[]): SQL {
  const kept = cleared.reduce<SQL>((current, fieldId) => sql`(${current} - ${key(fieldId)})`, sql`custom`);
  return sql`${kept} || ${JSON.stringify(set)}::jsonb`;
}
