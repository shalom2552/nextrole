import type { EntityType, FieldOfKind, OptionListParts } from "@jobtracker/shared";
import { type PgColumn, type PgTable, pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, snakeCase } from "../db/columns.js";
import type { ApiOptionListPart } from "../option-lists/parts.js";
import { kindPart } from "./kinds.js";

type OptionLists = OptionListParts<ApiOptionListPart>;

// A type's columns follow its fields, so Drizzle cannot type them; the store reads them by field key.
export type EntityTable = PgTable & { id: PgColumn; createdAt: PgColumn; updatedAt: PgColumn } & Record<string, PgColumn>;

function entityTableName(type: EntityType): string {
  return type.slug.replaceAll("-", "_");
}

function entityTable(type: EntityType, lists: OptionLists): EntityTable {
  const columns = type.fields.map((field) => kindPart(field).columns(field, { required: field.key === type.titleField, lists }));
  return pgTable(entityTableName(type), Object.assign(baseColumns(), ...columns)) as unknown as EntityTable;
}

// One row per option a record holds in a multi option field. Named `<type>_<field>_links`, so it never reads
// like the option list's own table (`organizations_kinds_links` beside `organization_kinds`).
function optionLinkTable(type: EntityType, field: FieldOfKind<"multiOption">, records: EntityTable, lists: OptionLists) {
  const name = `${entityTableName(type)}_${snakeCase(field.key)}_links`;
  return pgTable(
    name,
    {
      ...baseColumns(),
      recordId: uuid("record_id")
        .notNull()
        .references(() => records.id, { onDelete: "cascade" }),
      optionId: uuid("option_id")
        .notNull()
        .references(() => lists[field.list].table.id),
    },
    (table) => [uniqueIndex(`${name}_unique`).on(table.recordId, table.optionId)],
  );
}

export type OptionLinkTable = ReturnType<typeof optionLinkTable>;

export interface EntityTables {
  table: EntityTable;
  optionLinks: ReadonlyMap<string, OptionLinkTable>;
  // The link table of a multi option field, for `schema.ts` to export.
  link: (key: string) => OptionLinkTable;
}

export function entityTables(type: EntityType, lists: OptionLists): EntityTables {
  const table = entityTable(type, lists);
  const optionLinks = new Map(
    type.fields.flatMap((field) => (field.kind === "multiOption" ? [[field.key, optionLinkTable(type, field, table, lists)] as const] : [])),
  );
  return {
    table,
    optionLinks,
    link(key) {
      const found = optionLinks.get(key);
      if (!found) throw new Error(`${type.slug}.${key} is not a multi option field`);
      return found;
    },
  };
}
