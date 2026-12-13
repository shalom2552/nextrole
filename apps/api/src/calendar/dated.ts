import {
  copy,
  cutPerDay,
  type DatedAnswer,
  type DatedItem,
  type DatedRange,
  type OverdueRest,
  datedBounds,
  datedDays,
  datedFieldsOf,
  datedItemsOf,
  datedMaxDays,
  datedPath,
  dayMs,
  dayOf,
  daysAfter,
  type DatedFields,
  isCalendarDay,
  overdueItemsOf,
  overdueMax,
  type Repeat,
  type ResolvedEntityType,
  type ResolvedField,
  resolveEntityType,
  type UnnamedDatedItem,
  withParts,
} from "@nextrole/shared";
import { and, between, eq, gt, gte, isNotNull, isNull, lt, ne, or, type SQL, sql } from "drizzle-orm";
import { type PgColumn, unionAll } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import { readDefinitions } from "../custom-fields/store.js";
import { storedValue } from "../custom-fields/values-sql.js";
import type { Db } from "../db/database.js";
import { dayTimeKeys, kindPart, type Row, reminderKeys } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { type EntityTable, live } from "../entities/table.js";
import { Refusal } from "../errors.js";
import { reminderColumns } from "../notes/reminders.js";
import { queryOf, timeZoneOf, weekStartIn } from "../query.js";

interface DatedQuery {
  from?: string;
  to?: string;
  timeZone?: string;
  weekStart?: string;
}

interface DatedParts {
  registrations: readonly EntityRegistration[];
  stores: readonly Pick<EntityStore, "type" | "related">[];
  now?: () => Date;
}

type Bounds = DatedRange & ReturnType<typeof datedBounds>;

export type Span = DatedRange & { today: string };

interface Found {
  items: UnnamedDatedItem[];
  rests: OverdueRest[];
}

const halfDay = dayMs / 2;

function rangeOf({ from, to, timeZone, weekStart }: DatedQuery): DatedRange {
  if (!isCalendarDay(from) || !isCalendarDay(to)) throw new Refusal(400, copy.server.dated.dayError);
  if (to < from) throw new Refusal(400, copy.server.dated.orderError);
  if (datedDays({ from, to }) > datedMaxDays) throw new Refusal(400, copy.server.dated.lengthError(datedMaxDays));
  return { from, to, timeZone: timeZoneOf(timeZone), weekStart: weekStartIn(weekStart) };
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

function overdueOf({ table, type }: EntityRegistration, field: ResolvedField, { timeZone, today }: Span) {
  const { at, open, keys, column } = reminderColumns(table, type, field);
  const timed = column(keys.timed);
  const dayStart = datedBounds({ from: today, to: today, timeZone }).start;
  const before = or(and(eq(timed, true), lt(at, new Date(dayStart))), and(eq(timed, false), lt(at, new Date(Date.parse(`${today}T00:00:00.000Z`) - halfDay))));
  const localDay = sql`CASE WHEN ${timed} THEN (${at} AT TIME ZONE ${timeZone})::date ELSE ((${at} + interval '12 hours') AT TIME ZONE 'UTC')::date END`;
  return { where: and(live(table), open, before), order: [localDay, timed, at, table.createdAt, table.id] };
}

export async function datedOf(db: Db, registration: EntityRegistration, type: ResolvedEntityType, span: Span, overdue = overdueMax): Promise<Found> {
  const { table } = registration;
  const dated = datedFieldsOf(type);
  if (dated.dates.length === 0) return { items: [], rests: [] };
  const bounds = { ...span, ...datedBounds(span) };
  const columns: Record<string, PgColumn | SQL> = { id: table.id, made: table.createdAt };
  for (const field of dated.reads) {
    if (field.custom !== null) columns[field.key] = storedValue(field.key);
    else for (const key of columnKeys(field)) columns[key] = table[key] as PgColumn;
  }
  const holdsToday = span.today >= span.from && span.today <= span.to;
  const overdueFields = holdsToday ? dated.dates.filter((field) => field.custom === null && field.kind === "reminder" && field.allDay) : [];
  const inRangeRows = db
    .select({ ...columns, overdue: sql<string | null>`null::text`, total: sql<string | null>`null::bigint` })
    .from(table)
    .where(and(live(table), or(...dated.dates.map((field) => inRange(field, table, bounds, dated.end)), partsInRange(dated, table, bounds))));
  const overdueRows = overdueFields.map((field) => {
    const { where, order } = overdueOf(registration, field, span);
    return db
      .select({ ...columns, overdue: sql<string | null>`${field.key}::text`, total: sql<string | null>`count(*) over ()` })
      .from(table)
      .where(where)
      .orderBy(...order)
      .limit(overdue);
  });
  const [first, ...more] = overdueRows;
  const rows = (await (first ? unionAll(inRangeRows, first, ...more) : inRangeRows)) as Row[];
  const rests = new Map<string, number>();
  const read = rows.map((row) => ({
    row,
    record: { id: row.id as string, values: Object.fromEntries(dated.reads.map((field) => [field.key, field.custom !== null ? row[field.key] : kindPart(field).read(field, row)])) },
  }));
  const items = read.flatMap(({ row, record }) => {
    const made = (row.made as Date).toISOString();
    const marked = (found: UnnamedDatedItem[]) => found.map((item) => ({ ...item, made }));
    if (typeof row.overdue !== "string") return marked(datedItemsOf(dated, record, span, span.today));
    const field = row.overdue;
    rests.set(field, (rests.get(field) ?? Number(row.total)) - 1);
    return marked(overdueItemsOf(dated, record, span, span.today).filter((item) => item.field === field));
  });
  return {
    items: withParts(
      dated,
      read.map(({ record }) => record),
      items,
    ),
    rests: [...rests].flatMap(([field, more]) => (more > 0 ? [{ type: dated.type, field, day: span.today, more }] : [])),
  };
}

export async function withTitles(db: Db, stores: DatedParts["stores"], items: readonly UnnamedDatedItem[]): Promise<DatedItem[]> {
  const idsByType = new Map<string, Set<string>>();
  for (const item of items) idsByType.set(item.type, (idsByType.get(item.type) ?? new Set()).add(item.id));
  const names = new Map(await Promise.all([...idsByType].map(async ([slug, ids]) => [slug, await registrationOf(stores, slug).related(db, [...ids])] as const)));
  return items.flatMap((item) => {
    const record = names.get(item.type)?.get(item.id);
    return record ? [{ ...item, title: record.oneLine }] : [];
  });
}

export function datedRoutes(db: Db, { registrations, stores, now = () => new Date() }: DatedParts) {
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: DatedQuery }>(datedPath, { schema: queryOf("from", "to", "timeZone", "weekStart") }, async (request): Promise<DatedAnswer> => {
      const range = rangeOf(request.query);
      const span = { ...range, today: dayOf(now(), range.timeZone) };
      const definitions = await readDefinitions(db);
      const found = await Promise.all(registrations.map((registration) => datedOf(db, registration, resolveEntityType(registration.type, definitions), span)));
      const { items, more } = cutPerDay(
        found.flatMap((each) => each.items),
        range,
      );
      return { items: await withTitles(db, stores, items), more, overdueMore: found.flatMap((each) => each.rests) };
    });
  };
}
