import {
  copy,
  cutPerDay,
  type DatedAnswer,
  type DatedItem,
  type DatedRange,
  datedBounds,
  datedDays,
  datedFieldsOf,
  datedItemsOf,
  datedMaxDays,
  datedPath,
  dayMs,
  isCalendarDay,
  type Repeat,
  type ResolvedEntityType,
  type ResolvedField,
  resolveEntityType,
  type UnnamedDatedItem,
} from "@nextrole/shared";
import { and, between, gt, gte, lt, ne, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import { readDefinitions } from "../custom-fields/store.js";
import { storedValue } from "../custom-fields/values-sql.js";
import type { Db } from "../db/database.js";
import { dayTimeKeys, kindPart, type Row, reminderKeys } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { type EntityTable, live } from "../entities/table.js";
import { Refusal } from "../errors.js";
import { queryOf, timeZoneOf } from "../query.js";

interface DatedQuery {
  from?: string;
  to?: string;
  timeZone?: string;
}

interface DatedParts {
  registrations: readonly EntityRegistration[];
  stores: readonly Pick<EntityStore, "type" | "related">[];
}

type Bounds = DatedRange & ReturnType<typeof datedBounds>;

function rangeOf({ from, to, timeZone }: DatedQuery): DatedRange {
  if (!isCalendarDay(from) || !isCalendarDay(to)) throw new Refusal(400, copy.server.dated.dayError);
  if (to < from) throw new Refusal(400, copy.server.dated.orderError);
  if (datedDays({ from, to }) > datedMaxDays) throw new Refusal(400, copy.server.dated.lengthError(datedMaxDays));
  return { from, to, timeZone: timeZoneOf(timeZone) };
}

function columnKeys(field: ResolvedField): string[] {
  if (field.kind === "reminder") return Object.values(reminderKeys(field));
  if (field.kind === "followUp") return Object.values(dayTimeKeys(field));
  return [field.key];
}

function customInRange(id: string, { from, to, start, end }: Bounds): SQL {
  const value = sql`(custom ->> ${id}::text)`;
  const text = sql`${value} COLLATE "C"`;
  return sql`(jsonb_typeof(${storedValue(id)}) = 'string' AND CASE WHEN length(${value}) = 10 THEN ${text} BETWEEN ${from} AND ${to} ELSE ${text} >= ${start} AND ${text} < ${end} END)`;
}

function inRange(field: ResolvedField, table: EntityTable, bounds: Bounds, ends: ResolvedField | undefined): SQL | undefined {
  if (field.custom !== null) return customInRange(field.key, bounds);
  const start = new Date(bounds.start);
  const end = new Date(bounds.end);
  const column = (key: string) => table[key] as PgColumn;
  const overlaps = ends && field.role === "start" ? gt(column(ends.key), start) : undefined;
  if (field.kind === "date") return field.time ? and(lt(column(field.key), end), or(gte(column(field.key), start), overlaps)) : between(column(field.key), bounds.from, bounds.to);
  const at = column(dayTimeKeys(field).at);
  const [dayStart, dayEnd] = [new Date(start.getTime() - dayMs), new Date(end.getTime() + dayMs)];
  if (field.kind === "followUp") return and(lt(at, dayEnd), or(gte(at, dayStart), overlaps));
  if (field.kind === "reminder") return and(lt(at, dayEnd), or(gte(at, dayStart), overlaps, ne(column(reminderKeys(field).repeat), "never" satisfies Repeat)));
  throw new Error(`${field.key} is a ${field.kind}, which holds no date`);
}

async function datedOf(db: Db, { table }: EntityRegistration, type: ResolvedEntityType, range: DatedRange): Promise<UnnamedDatedItem[]> {
  const dated = datedFieldsOf(type);
  if (dated.dates.length === 0) return [];
  const fieldsToRead = [...dated.dates, ...[dated.end, dated.color].filter((field) => field !== undefined)];
  const bounds = { ...range, ...datedBounds(range) };
  const columns: Record<string, PgColumn | SQL> = { id: table.id };
  for (const field of fieldsToRead) {
    if (field.custom !== null) columns[field.key] = storedValue(field.key);
    else for (const key of columnKeys(field)) columns[key] = table[key] as PgColumn;
  }
  const rows = (await db
    .select(columns)
    .from(table)
    .where(and(live(table), or(...dated.dates.map((field) => inRange(field, table, bounds, dated.end)))))) as Row[];
  return rows.flatMap((row) => {
    const values = Object.fromEntries(fieldsToRead.map((field) => [field.key, field.custom !== null ? row[field.key] : kindPart(field).read(field, row)]));
    return datedItemsOf(dated, { id: row.id as string, values }, range);
  });
}

async function withTitles(db: Db, stores: DatedParts["stores"], items: readonly UnnamedDatedItem[]): Promise<DatedItem[]> {
  const idsByType = new Map<string, Set<string>>();
  for (const item of items) idsByType.set(item.type, (idsByType.get(item.type) ?? new Set()).add(item.id));
  const names = new Map(await Promise.all([...idsByType].map(async ([slug, ids]) => [slug, await registrationOf(stores, slug).related(db, [...ids])] as const)));
  return items.flatMap((item) => {
    const record = names.get(item.type)?.get(item.id);
    return record ? [{ ...item, title: record.oneLine }] : [];
  });
}

export function datedRoutes(db: Db, { registrations, stores }: DatedParts) {
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: DatedQuery }>(datedPath, { schema: queryOf("from", "to", "timeZone") }, async (request): Promise<DatedAnswer> => {
      const range = rangeOf(request.query);
      const definitions = await readDefinitions(db);
      const found = await Promise.all(registrations.map((registration) => datedOf(db, registration, resolveEntityType(registration.type, definitions), range)));
      const { items, more } = cutPerDay(found.flat(), range);
      return { items: await withTitles(db, stores, items), more };
    });
  };
}
