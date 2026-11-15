import type { EntityType, FieldOfKind, OptionListParts } from "@jobtracker/shared";
import { index, integer, jsonb, type PgColumn, type PgTable, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, snakeCase } from "../db/columns.js";
import { type ApiOptionListPart, builtInOptions } from "../option-lists/parts.js";
import { kindPart } from "./kinds.js";

type OptionLists = OptionListParts<ApiOptionListPart>;

// A type's columns follow its fields, so Drizzle cannot type them; the store reads them by field key.
export type EntityTable = PgTable & { id: PgColumn; createdAt: PgColumn; updatedAt: PgColumn; custom: PgColumn } & Record<string, PgColumn>;

function entityTableName(type: EntityType): string {
  return type.slug.replaceAll("-", "_");
}

function entityTable(type: EntityType, lists: OptionLists): EntityTable {
  const columns = type.fields.map((field) => kindPart(field).columns(field, { required: field.key === type.titleField, lists }));
  return pgTable(entityTableName(type), Object.assign(baseColumns(), { custom: jsonb("custom").notNull().default({}) }, ...columns)) as unknown as EntityTable;
}

// One row per option a record holds in a multi option field. Named `<type>_<field>_links`, so it never reads
// like the option list's own table (`organizations_kind_links` beside `organization_kinds`).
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
        .references(() => builtInOptions(lists, field.list).id),
    },
    (table) => [uniqueIndex(`${name}_unique`).on(table.recordId, table.optionId)],
  );
}

export type OptionLinkTable = ReturnType<typeof optionLinkTable>;

function labeledValueTable(type: EntityType, field: FieldOfKind<"labeledValues">, records: EntityTable, lists: OptionLists) {
  const name = `${entityTableName(type)}_${snakeCase(field.key)}_values`;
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
      value: text("value").notNull(),
      position: integer("position").notNull(),
    },
    (table) => [index(`${name}_record_id`).on(table.recordId)],
  );
}

export type ValueTable = ReturnType<typeof labeledValueTable>;

export interface EntityTables {
  table: EntityTable;
  optionLinks: ReadonlyMap<string, OptionLinkTable>;
  valueTables: ReadonlyMap<string, ValueTable>;
  ownTables: readonly PgTable[];
  link: (key: string) => OptionLinkTable;
  values: (key: string) => ValueTable;
}

export function entityTables(type: EntityType, lists: OptionLists): EntityTables {
  const table = entityTable(type, lists);
  const optionLinks = new Map(
    type.fields.flatMap((field) => (field.kind === "multiOption" ? [[field.key, optionLinkTable(type, field, table, lists)] as const] : [])),
  );
  const valueTables = new Map(
    type.fields.flatMap((field) => (field.kind === "labeledValues" ? [[field.key, labeledValueTable(type, field, table, lists)] as const] : [])),
  );
  return {
    table,
    optionLinks,
    valueTables,
    ownTables: [...optionLinks.values(), ...valueTables.values()],
    link(key) {
      const found = optionLinks.get(key);
      if (!found) throw new Error(`${type.slug}.${key} is not a multi option field`);
      return found;
    },
    values(key) {
      const found = valueTables.get(key);
      if (!found) throw new Error(`${type.slug}.${key} is not a labeled values field`);
      return found;
    },
  };
}
