import { type EntityType, isRequiredField, type RelatedRecord, relatedRecord } from "@nextrole/shared";
import { asc, inArray, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn } from "drizzle-orm/pg-core";
import type { JournalReader } from "../journal/journal.js";
import { apiOptionListParts } from "../option-lists/parts.js";
import { createSubtitles } from "./subtitles.js";
import type { EntityTables } from "./table.js";

export interface EntityRegistration extends EntityTables {
  type: EntityType;
}

// A type's registration, store or other per-type part, by slug.
export function registrationOf<T extends { type: EntityType }>(entities: readonly T[], slug: string): T {
  const found = entities.find((entity) => entity.type.slug === slug);
  if (!found) throw new Error(`no entity type ${slug}`);
  return found;
}

const subtitles = createSubtitles({ lists: apiOptionListParts });

// A type's records as a relation value names them, by title: those with the ids given, or all of them. Read with the
// subtitle, so an Application is named by its Organization and its Role's name ("Acme · Engineer") and two at one
// Organization tell apart, in that order.
export async function relatedRecords({ table, type, title: titleOf }: EntityRegistration, db: JournalReader, ids?: readonly string[]): Promise<RelatedRecord[]> {
  const title = titleOf();
  const field = type.subtitleField;
  const subtitle = field === undefined ? sql`NULL` : (table[field] as PgColumn);
  const query = db.select({ id: table.id, title, subtitle }).from(table);
  const rows = (await (ids ? query.where(inArray(table.id, [...ids])) : query).orderBy(asc(title), asc(table.id))) as {
    id: string;
    title: string;
    subtitle: unknown;
  }[];
  const named = await subtitles.of(db, type, rows.map((row) => ({ id: row.id, values: field === undefined ? {} : { [field]: row.subtitle } })));
  // Titles come in SQL's order; the names only after it.
  const firstAt = new Map<string, number>();
  for (const [index, row] of rows.entries()) if (!firstAt.has(row.title)) firstAt.set(row.title, index);
  const byName = (a: string | null, b: string | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a.localeCompare(b));
  return rows
    .map((row) => ({ row, name: named.get(row.id) ?? null }))
    .toSorted((a, b) => (firstAt.get(a.row.title) ?? 0) - (firstAt.get(b.row.title) ?? 0) || byName(a.name, b.name))
    .map(({ row, name }) => relatedRecord(type, { id: row.id, title: row.title, values: {}, subtitleText: name }));
}

// The records table by name, for raw SQL that must leave `updatedAt` alone.
export function recordsTable({ table }: EntityRegistration) {
  return sql.identifier(getTableConfig(table).name);
}

// Records deleted with a record of `slug`: those whose required built-in relation points at it (its foreign key cascades).
export interface Dependent {
  registration: EntityRegistration;
  column: PgColumn;
}

export function dependentsOf(entities: readonly EntityRegistration[], slug: string): Dependent[] {
  return entities.flatMap((registration) =>
    registration.type.fields
      .filter((field) => field.kind === "relation" && field.target === slug && isRequiredField(registration.type, field))
      .map((field) => ({ registration, column: registration.table[field.key] as PgColumn })),
  );
}
