import { type EntityType, isRequiredField } from "@nextrole/shared";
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
