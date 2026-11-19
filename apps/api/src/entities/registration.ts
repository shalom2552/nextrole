import { type EntityType, isRequiredField, type RelatedRecord, relatedRecord } from "@nextrole/shared";
import { asc, inArray, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn } from "drizzle-orm/pg-core";
import type { JournalReader } from "../journal/journal.js";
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

// A type's records as a relation value names them, by title: those with the ids given, or all of them. Read with the
// subtitle field, so an Application is named by its Organization and its Role ("Acme · Engineer") and two at one
// Organization tell apart.
export async function relatedRecords({ table, type, title: titleOf }: EntityRegistration, db: JournalReader, ids?: readonly string[]): Promise<RelatedRecord[]> {
  const title = titleOf();
  const subtitle = type.subtitleField === undefined ? undefined : (table[type.subtitleField] as PgColumn);
  const query = db.select({ id: table.id, title, subtitle: subtitle ?? sql`NULL` }).from(table);
  const order = subtitle ? [asc(title), asc(subtitle), asc(table.id)] : [asc(title), asc(table.id)];
  const rows = (await (ids ? query.where(inArray(table.id, [...ids])) : query).orderBy(...order)) as {
    id: string;
    title: string;
    subtitle: unknown;
  }[];
  const field = type.subtitleField;
  return rows.map((row) => relatedRecord(type, { id: row.id, title: row.title, values: field === undefined ? {} : { [field]: row.subtitle } }));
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
