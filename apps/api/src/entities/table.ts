import { type EntityType, type FieldDefinition, type FieldOfKind, isRequiredField, type OptionListParts, titleFieldOf } from "@nextrole/shared";
import { type SQL, sql } from "drizzle-orm";
import { getTableConfig, jsonb, type PgColumn, type PgTable, pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes, snakeCase } from "../db/columns.js";
import { type ApiOptionListPart, builtInOptions } from "../option-lists/parts.js";
import { kindPart } from "./kinds.js";

type OptionLists = OptionListParts<ApiOptionListPart>;

// A type's columns follow its fields, so Drizzle cannot type them; the store reads them by field key.
export type EntityTable = PgTable & { id: PgColumn; createdAt: PgColumn; updatedAt: PgColumn; custom: PgColumn } & Record<string, PgColumn>;

function entityTableName(type: EntityType): string {
  return type.slug.replaceAll("-", "_");
}

export type EntityTablesOf = (slug: string) => EntityTables;

const noRecords: EntityTablesOf = (slug) => {
  throw new Error(`no entity tables for ${slug}`);
};

const foreignKeyKinds: ReadonlySet<FieldDefinition["kind"]> = new Set(["singleOption", "relation"]);

function entityTable(type: EntityType, lists: OptionLists, records: EntityTablesOf): EntityTable {
  const name = entityTableName(type);
  const columns = type.fields.map((field) => kindPart(field).columns(field, { required: isRequiredField(type, field), lists, records }));
  const foreignKeys = type.fields.filter((field) => foreignKeyKinds.has(field.kind)).map((field) => field.key);
  return pgTable(name, Object.assign(baseColumns(), { custom: jsonb("custom").notNull().default({}) }, ...columns), (table) => {
    const byKey = table as Record<string, PgColumn>;
    return [
      ...foreignKeyIndexes(
        name,
        foreignKeys.map((key) => byKey[key] as PgColumn),
      ),
      ...type.fields.flatMap((field) => kindPart(field).checks?.(field, name, byKey) ?? []),
    ];
  }) as unknown as EntityTable;
}

// A column by name, qualified by its table, so it reads the same inside a subquery and in a select Drizzle would
// otherwise print it bare in.
function qualified(column: PgColumn): SQL {
  return sql`${sql.identifier(getTableConfig(column.table).name)}.${sql.identifier(column.name)}`;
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
    (table) => [uniqueIndex(`${name}_unique`).on(table.recordId, table.optionId), ...foreignKeyIndexes(name, [table.optionId])],
  );
}

export type OptionLinkTable = ReturnType<typeof optionLinkTable>;

export interface EntityTables {
  table: EntityTable;
  // What the records are named by: the title column, or the target's title when the title is a relation.
  title: () => SQL;
  // The line under the title as text: the subtitle column, or its option's name; NULL for a type with none.
  subtitle: () => SQL;
  optionLinks: ReadonlyMap<string, OptionLinkTable>;
  ownTables: readonly PgTable[];
  link: (key: string) => OptionLinkTable;
}

export function entityTables(type: EntityType, lists: OptionLists, records: EntityTablesOf = noRecords): EntityTables {
  const table = entityTable(type, lists, records);
  const optionLinks = new Map(
    type.fields.flatMap((field) => (field.kind === "multiOption" ? [[field.key, optionLinkTable(type, field, table, lists)] as const] : [])),
  );
  const titleField = titleFieldOf(type);
  const titleColumn = table[type.titleField];
  if (!titleField || !titleColumn) throw new Error(`${type.slug} has no column for its title field`);
  const subtitleField = type.fields.find((field) => field.key === type.subtitleField);
  return {
    table,
    title() {
      if (titleField.kind !== "relation") return qualified(titleColumn);
      const target = records(titleField.target);
      return sql`(SELECT ${target.title()} FROM ${target.table} WHERE ${qualified(target.table.id)} = ${qualified(titleColumn)})`;
    },
    subtitle() {
      const column = subtitleField && table[subtitleField.key];
      if (!subtitleField || !column) return sql`NULL`;
      if (subtitleField.kind !== "singleOption") return qualified(column);
      const options = builtInOptions(lists, subtitleField.list);
      return sql`(SELECT ${qualified(options.name)} FROM ${options} WHERE ${qualified(options.id)} = ${qualified(column)})`;
    },
    optionLinks,
    ownTables: [...optionLinks.values()],
    link(key) {
      const found = optionLinks.get(key);
      if (!found) throw new Error(`${type.slug}.${key} is not a multi option field`);
      return found;
    },
  };
}
