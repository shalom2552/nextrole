import type { EntityType } from "@jobtracker/shared";
import { sql } from "drizzle-orm";
import { getTableConfig, type PgColumn } from "drizzle-orm/pg-core";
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

export function titleColumn({ type, table }: EntityRegistration): PgColumn {
  const title = table[type.titleField];
  if (!title) throw new Error(`${type.slug} has no column for its title field`);
  return title;
}

// The records table by name, for raw SQL that must leave `updatedAt` alone.
export function recordsTable({ table }: EntityRegistration) {
  return sql.identifier(getTableConfig(table).name);
}
