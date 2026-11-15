import type { OptionListDefinition } from "@jobtracker/shared";
import { sql } from "drizzle-orm";
import { integer, type PgColumn, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes } from "../db/columns.js";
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
    (table) => [optionNameIndex(name, table.name), ...foreignKeyIndexes(name, [table.color])],
  );
}
