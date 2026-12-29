import { type EntityRecord, type EntityType, isRequiredField, type RelatedRecord, relatedRecord, type Settings } from "@nextrole/shared";
import { asc, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn } from "drizzle-orm/pg-core";
import { compareKeys } from "../db/lock-order.js";
import type { JournalReader } from "../journal/journal.js";
import { apiOptionListParts } from "../option-lists/parts.js";
import { keyColumn } from "./kinds.js";
import { createSubtitles } from "./subtitles.js";
import { sweepsOf } from "./sweeps.js";
import type { EntityTables } from "./table.js";

export type SharedRead<T> = (db: JournalReader, ids: readonly string[], now: Date) => Promise<T>;

export interface ComputedRead {
  records: readonly EntityRecord[];
  now: Date;
  settings: () => Promise<Settings>;
  shared: <T>(read: SharedRead<T>) => Promise<T>;
}

export type ComputedReader = (read: ComputedRead) => Promise<ReadonlyMap<string, unknown>>;

export interface EntityRegistration extends EntityTables {
  type: EntityType;
  computed?: Readonly<Record<string, ComputedReader>>;
}

export function registrationOf<T extends { type: EntityType }>(entities: readonly T[], slug: string): T {
  const found = entities.find((entity) => entity.type.slug === slug);
  if (!found) throw new Error(`no entity type ${slug}`);
  return found;
}

const subtitles = createSubtitles({ lists: apiOptionListParts });

export async function relatedRecords({ table, type, title: titleOf }: EntityRegistration, db: JournalReader, ids?: readonly string[]): Promise<RelatedRecord[]> {
  const title = titleOf();
  const field = type.fields.find((candidate) => candidate.key === type.subtitleField);
  const subtitle = field && keyColumn(field) ? (table[field.key] as PgColumn) : sql`NULL`;
  const query = db.select({ id: table.id, title, subtitle, archivedAt: table.archivedAt }).from(table);
  const rows = (await (ids ? query.where(sql`${table.id} = ANY(${sql.param([...ids])}::uuid[])`) : query).orderBy(asc(title), asc(table.id))) as {
    id: string;
    title: string;
    subtitle: unknown;
    archivedAt: Date | null;
  }[];
  const named = await subtitles.of(
    db,
    type,
    rows.map((row) => ({ id: row.id, values: field === undefined ? {} : { [field.key]: row.subtitle } })),
  );
  const firstAt = new Map<string, number>();
  for (const [index, row] of rows.entries()) if (!firstAt.has(row.title)) firstAt.set(row.title, index);
  const byName = (a: string | null, b: string | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a.localeCompare(b));
  return rows
    .map((row) => ({ row, name: named.get(row.id) ?? null }))
    .toSorted((a, b) => (firstAt.get(a.row.title) ?? 0) - (firstAt.get(b.row.title) ?? 0) || byName(a.name, b.name))
    .map(({ row, name }) => relatedRecord(type, { id: row.id, title: row.title, values: {}, subtitleText: name, archivedAt: row.archivedAt?.toISOString() ?? null }));
}

export function recordsTable({ table }: EntityRegistration) {
  return sql.identifier(getTableConfig(table).name);
}

export interface Dependent {
  registration: EntityRegistration;
  column: PgColumn;
}

export function dependentsOf(entities: readonly EntityRegistration[], slug: string): Dependent[] {
  return entities.flatMap((registration) =>
    registration.type.fields
      .filter((field) => field.kind === "relation" && field.target === slug && (isRequiredField(registration.type, field) || field.cascade === true))
      .map((field) => ({ registration, column: registration.table[field.key] as PgColumn })),
  );
}

export function recordLockOrder(entities: readonly EntityRegistration[]): EntityRegistration[] {
  const lockedAfter = new Map(
    entities.map((entity) => {
      const slug = entity.type.slug;
      const dependents = dependentsOf(entities, slug);
      const later = [...dependents, ...sweepsOf(entities, slug, dependents)].map(({ registration }) => registration.type.slug);
      return [slug, new Set(later.filter((other) => other !== slug))];
    }),
  );
  const tableName = (entity: EntityRegistration) => getTableConfig(entity.table).name;
  const ordered: EntityRegistration[] = [];
  let left = entities.toSorted((a, b) => compareKeys(tableName(a), tableName(b)));
  while (left.length > 0) {
    const next = left.find((entity) => !left.some((other) => lockedAfter.get(other.type.slug)?.has(entity.type.slug)));
    if (!next) throw new Error("record types whose deletes lock each other's rows in a cycle");
    ordered.push(next);
    left = left.filter((entity) => entity !== next);
  }
  return ordered;
}
