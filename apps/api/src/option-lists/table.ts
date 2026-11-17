import type { Option, OptionListDefinition } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { integer, type PgColumn, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes, oneOf } from "../db/columns.js";
import { settingColumns } from "../settings/columns.js";

export function optionTableName(definition: OptionListDefinition): string {
  return definition.slug.replaceAll("-", "_");
}

export function optionColumns(definition: OptionListDefinition) {
  return {
    ...baseColumns(),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    ...settingColumns(definition.extras),
  };
}

export const optionNameUnique = (tableName: string) => `${tableName}_name_unique`;

export function optionNameIndex(tableName: string, name: PgColumn) {
  return uniqueIndex(optionNameUnique(tableName)).on(sql`lower(${name})`);
}

export function optionListTable(definition: OptionListDefinition, palette: { id: PgColumn }) {
  const name = optionTableName(definition);
  return pgTable(
    name,
    {
      ...optionColumns(definition),
      color: uuid("color_id")
        .notNull()
        .references(() => palette.id),
    },
    (table) => [
      optionNameIndex(name, table.name),
      ...foreignKeyIndexes(name, [table.color]),
      ...selectChecks(name, definition, table),
    ],
  );
}

// The api refuses an unknown select value already; the check keeps undo and hand-written SQL from storing one too.
function selectChecks(tableName: string, definition: OptionListDefinition, columns: Record<string, PgColumn>) {
  return Object.entries(definition.extras).flatMap(([key, extra]) => {
    const column = columns[key];
    if (extra.kind !== "select" || !column) return [];
    return [oneOf(tableName, column, extra.options.map((option) => option.value))];
  });
}

export function optionOf(definition: OptionListDefinition, row: Record<string, unknown>): Option {
  return {
    id: row.id as string,
    name: row.name as string,
    position: row.position as number,
    color: row.color as string,
    extras: Object.fromEntries(Object.keys(definition.extras).map((key) => [key, row[key]])),
  };
}
