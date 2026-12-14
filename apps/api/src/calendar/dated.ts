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
  type FieldDefinition,
  dayOf,
  daysAfter,
  type DatedFields,
  isCalendarDay,
  linkHolder,
  type Repeat,
  type ResolvedEntityType,
  type ResolvedField,
  resolveEntityType,
  type UnnamedDatedItem,
  withParts,
} from "@nextrole/shared";
import { and, between, gt, gte, isNotNull, isNull, lt, ne, or, type SQL, sql } from "drizzle-orm";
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
import { queryOf, timeZoneOf, weekStartIn } from "../query.js";
import type { FirstLink, RecordLinks } from "../record-links/store.js";

interface DatedQuery {
  from?: string;
  to?: string;
  timeZone?: string;
  weekStart?: string;
}

interface DatedParts extends Titles {
  registrations: readonly EntityRegistration[];
  now?: () => Date;
}

type Bounds = DatedRange & ReturnType<typeof datedBounds>;

export type Span = DatedRange & { today: string };

function rangeOf({ from, to, timeZone, weekStart }: DatedQuery): DatedRange {
  if (!isCalendarDay(from) || !isCalendarDay(to)) throw new Refusal(400, copy.server.dated.dayError);
  if (to < from) throw new Refusal(400, copy.server.dated.orderError);
  if (datedDays({ from, to }) > datedMaxDays) throw new Refusal(400, copy.server.dated.lengthError(datedMaxDays));
  return { from, to, timeZone: timeZoneOf(timeZone), weekStart: weekStartIn(weekStart) };
}

export function columnKeys(field: FieldDefinition): string[] {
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
  if (field.kind === "reminder") {
    const { repeat, until } = reminderKeys(field);
    const repeating = and(ne(column(repeat), "never" satisfies Repeat), or(isNull(column(until)), gte(column(until), daysAfter(bounds.from, -1))));
    return and(lt(at, dayEnd), or(gte(at, dayStart), overlaps, repeating));
  }
  throw new Error(`${field.key} is a ${field.kind}, which holds no date`);
}

function partsInRange({ series }: DatedFields, table: EntityTable, { from, to }: Bounds): SQL | undefined {
  if (!series) return undefined;
  return and(isNotNull(table[series.link] as PgColumn), between(table[series.day] as PgColumn, daysAfter(from, -1), daysAfter(to, 1)));
}

export async function datedOf(db: Db, registration: EntityRegistration, type: ResolvedEntityType, span: Span): Promise<UnnamedDatedItem[]> {
  const { table } = registration;
  const dated = datedFieldsOf(type);
  if (dated.dates.length === 0) return [];
  const bounds = { ...span, ...datedBounds(span) };
  const columns: Record<string, PgColumn | SQL> = { id: table.id, made: table.createdAt };
  for (const field of dated.reads) {
    if (field.custom !== null) columns[field.key] = storedValue(field.key);
    else for (const key of columnKeys(field)) columns[key] = table[key] as PgColumn;
  }
  const rows = (await db
    .select(columns)
    .from(table)
    .where(and(live(table), or(...dated.dates.map((field) => inRange(field, table, bounds, dated.end)), partsInRange(dated, table, bounds))))) as Row[];
  const read = rows.map((row) => ({
    made: (row.made as Date).toISOString(),
    record: { id: row.id as string, values: Object.fromEntries(dated.reads.map((field) => [field.key, field.custom !== null ? row[field.key] : kindPart(field).read(field, row)])) },
  }));
  return withParts(
    dated,
    read.map(({ record }) => record),
    read.flatMap(({ made, record }) => datedItemsOf(dated, record, span, span.today).map((item) => ({ ...item, made }))),
  );
}

export interface Titles {
  stores: readonly Pick<EntityStore, "type" | "related">[];
  links: RecordLinks;
}

export async function withTitles(db: Db, { stores, links }: Titles, items: readonly UnnamedDatedItem[]): Promise<DatedItem[]> {
  const datedOf = new Map(stores.map((store) => [store.type.slug, datedFieldsOf(resolveEntityType(store.type, []))]));
  const holderOf = (item: UnnamedDatedItem) => {
    const dated = datedOf.get(item.type);
    const id = dated && linkHolder(dated, item);
    return dated?.links && id ? { field: dated.links.key, id } : null;
  };
  const holders = new Map<string, Set<string>>();
  for (const item of items) {
    const holder = holderOf(item);
    if (holder) holders.set(holder.field, (holders.get(holder.field) ?? new Set()).add(holder.id));
  }
  const firsts = new Map<string, Map<string, FirstLink>>();
  for (const [field, ids] of holders) firsts.set(field, await links.first(db, field, [...ids]));
  const firstOf = (item: UnnamedDatedItem) => {
    const holder = holderOf(item);
    return holder ? firsts.get(holder.field)?.get(holder.id) : undefined;
  };
  const idsByType = new Map<string, Set<string>>();
  const want = ({ type, id }: { type: string; id: string }) => idsByType.set(type, (idsByType.get(type) ?? new Set()).add(id));
  for (const item of items) want(item);
  for (const found of firsts.values()) for (const { link } of found.values()) want(link);
  const names = new Map(await Promise.all([...idsByType].map(async ([slug, ids]) => [slug, await registrationOf(stores, slug).related(db, [...ids])] as const)));
  const nameOf = ({ type, id }: { type: string; id: string }) => names.get(type)?.get(id)?.oneLine;
  return items.flatMap((item) => {
    const title = nameOf(item);
    const first = firstOf(item);
    const linked = first && nameOf(first.link);
    return title === undefined ? [] : [{ ...item, title, ...(first && linked !== undefined && { linked: { title: linked, more: first.count - 1 } }) }];
  });
}

export function datedRoutes(db: Db, { registrations, stores, links, now = () => new Date() }: DatedParts) {
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: DatedQuery }>(datedPath, { schema: queryOf("from", "to", "timeZone", "weekStart") }, async (request): Promise<DatedAnswer> => {
      const range = rangeOf(request.query);
      const span = { ...range, today: dayOf(now(), range.timeZone) };
      const definitions = await readDefinitions(db);
      const found = await Promise.all(registrations.map((registration) => datedOf(db, registration, resolveEntityType(registration.type, definitions), span)));
      const { items, more } = cutPerDay(found.flat(), range);
      return { items: await withTitles(db, { stores, links }, items), more };
    });
  };
}
