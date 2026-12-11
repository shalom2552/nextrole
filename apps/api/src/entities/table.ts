import { type EntityType, type FieldDefinition, type FieldOfKind, isRequiredField, isStoredField, type OptionListParts, type SeriesFields, titleFieldOf } from "@nextrole/shared";
import { isNull, type SQL, sql } from "drizzle-orm";
import { getTableConfig, jsonb, type PgColumn, type PgColumnBuilderBase, type PgTable, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes, snakeCase } from "../db/columns.js";
import { type ApiOptionListPart, builtInOptions } from "../option-lists/parts.js";
import { hasColumn, kindPart } from "./kinds.js";

type OptionLists = OptionListParts<ApiOptionListPart>;

export type EntityTable = PgTable & { id: PgColumn; createdAt: PgColumn; updatedAt: PgColumn; archivedAt: PgColumn; custom: PgColumn } & Record<string, PgColumn>;

export const live = (table: { archivedAt: PgColumn }): SQL => isNull(table.archivedAt);

function entityTableName(type: EntityType): string {
  return type.slug.replaceAll("-", "_");
}

export type EntityTablesOf = (slug: string) => EntityTables;

export const noRecords: EntityTablesOf = (slug) => {
  throw new Error(`no entity tables for ${slug}`);
};

const foreignKeyKinds: ReadonlySet<FieldDefinition["kind"]> = new Set(["singleOption", "relation"]);

interface FieldColumnsContext {
  lists: OptionLists;
  records: EntityTablesOf;
  required: (field: FieldDefinition) => boolean;
}

export function fieldColumns(fields: readonly FieldDefinition[], { lists, records, required }: FieldColumnsContext): Record<string, PgColumnBuilderBase> {
  return Object.assign({}, ...fields.map((field) => kindPart(field).columns(field, { required: required(field), lists, records })));
}

export function fieldConstraints(name: string, fields: readonly FieldDefinition[], table: Record<string, PgColumn>, indexed: ReadonlySet<string> = new Set()) {
  const foreignKeys = fields.filter((field) => foreignKeyKinds.has(field.kind) && hasColumn(field) && !indexed.has(field.key)).map((field) => table[field.key] as PgColumn);
  return [...foreignKeyIndexes(name, foreignKeys), ...fields.flatMap((field) => kindPart(field).checks?.(field, name, table) ?? [])];
}

export const seriesIndexName = (tableName: string, series: SeriesFields) => `${tableName}_${snakeCase(series.link)}_unique`;

function seriesIndexes(name: string, type: EntityType, table: Record<string, PgColumn>) {
  const { series } = type;
  if (!series) return [];
  return [uniqueIndex(seriesIndexName(name, series)).on(table[series.link] as PgColumn, table[series.day] as PgColumn)];
}

function entityTable(type: EntityType, lists: OptionLists, records: EntityTablesOf): EntityTable {
  const name = entityTableName(type);
  const stored = type.fields.filter(isStoredField);
  const columns = fieldColumns(stored, { lists, records, required: (field) => isRequiredField(type, field) });
  const indexed = new Set(type.series ? [type.series.link] : []);
  return pgTable(name, { ...baseColumns(), archivedAt: timestamp("archived_at", { withTimezone: true }), custom: jsonb("custom").notNull().default({}), ...columns }, (table) => [
    ...seriesIndexes(name, type, table as Record<string, PgColumn>),
    ...fieldConstraints(name, stored, table as Record<string, PgColumn>, indexed),
  ]) as unknown as EntityTable;
}

export function qualified(column: PgColumn): SQL {
  return sql`${sql.identifier(getTableConfig(column.table).name)}.${sql.identifier(column.name)}`;
}

export function optionLinkTable(owner: string, field: FieldOfKind<"multiOption">, records: { id: PgColumn }, lists: OptionLists) {
  const name = `${owner}_${snakeCase(field.key)}_links`;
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
    (table) => [uniqueIndex(`${name}_unique`).on(table.recordId, table.optionId), ...foreignKeyIndexes(name, [table.optionId])],
  );
}

export type OptionLinkTable = ReturnType<typeof optionLinkTable>;

function relationLinkTable(type: EntityType, field: FieldOfKind<"relation">, records: EntityTable, recordsOf: EntityTablesOf) {
  const name = `${entityTableName(type)}_${snakeCase(field.key)}_links`;
  return pgTable(
    name,
    {
      ...baseColumns(),
      recordId: uuid("record_id")
        .notNull()
        .references(() => records.id, { onDelete: "cascade" }),
      targetId: uuid("target_id")
        .notNull()
        .references(() => recordsOf(field.target).table.id, { onDelete: "cascade" }),
    },
    (table) => [uniqueIndex(`${name}_unique`).on(table.recordId, table.targetId), ...foreignKeyIndexes(name, [table.targetId])],
  );
}

export type RelationLinkTable = ReturnType<typeof relationLinkTable>;

export interface EntityTables {
  table: EntityTable;
  title: () => SQL;
  optionLinks: ReadonlyMap<string, OptionLinkTable>;
  relationLinks: ReadonlyMap<string, RelationLinkTable>;
  ownTables: readonly PgTable[];
  link: (key: string) => OptionLinkTable;
  relationLink: (key: string) => RelationLinkTable;
}

export function entityTables(type: EntityType, lists: OptionLists, records: EntityTablesOf = noRecords): EntityTables {
  const table = entityTable(type, lists, records);
  const optionLinks = new Map(type.fields.flatMap((field) => (field.kind === "multiOption" ? [[field.key, optionLinkTable(entityTableName(type), field, table, lists)] as const] : [])));
  const relationLinks = new Map(type.fields.flatMap((field) => (field.kind === "relation" && field.several ? [[field.key, relationLinkTable(type, field, table, records)] as const] : [])));
  const titleField = titleFieldOf(type);
  const titleColumn = table[type.titleField];
  if (!titleField || (!titleColumn && !titleField.computed)) throw new Error(`${type.slug} has no column for its title field`);
  return {
    table,
    title() {
      if (!titleColumn) return sql`NULL::text`;
      if (titleField.kind !== "relation") return qualified(titleColumn);
      const target = records(titleField.target);
      return sql`(SELECT ${target.title()} FROM ${target.table} WHERE ${qualified(target.table.id)} = ${qualified(titleColumn)})`;
    },
    optionLinks,
    relationLinks,
    ownTables: [...optionLinks.values(), ...relationLinks.values()],
    link(key) {
      const found = optionLinks.get(key);
      if (!found) throw new Error(`${type.slug}.${key} is not a multi option field`);
      return found;
    },
    relationLink(key) {
      const found = relationLinks.get(key);
      if (!found) throw new Error(`${type.slug}.${key} is not a built-in relation to several records`);
      return found;
    },
  };
}
