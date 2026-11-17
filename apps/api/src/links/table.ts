import { type EntitySlug, type LinkDefinition, linkIdKey, linkSideNames } from "@nextrole/shared";
import { getTableConfig, type PgColumn, type PgTable, pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes, snakeCase } from "../db/columns.js";
import { apiEntityParts } from "../entities/parts.js";
import { apiOptionListParts, builtInOptions } from "../option-lists/parts.js";

export const linkTableName = (link: LinkDefinition) => `${linkSideNames(link).map(snakeCase).join("_")}_links`;

const sideColumn = (name: string, target: () => PgColumn) => uuid(name).notNull().references(target, { onDelete: "cascade" });

// `<side>_id` per side, deleted with either record, and `role_id` from the link's list. The unique pair's index leads
// with the first side, so only the second gets its own.
export function linkTable<const Side extends string>(link: LinkDefinition<string, Side>) {
  const name = linkTableName(link);
  const [first, second] = linkSideNames(link);
  const sides = Object.fromEntries(
    linkSideNames(link).map((side) => [
      linkIdKey(side),
      sideColumn(`${snakeCase(side)}_id`, () => apiEntityParts[link.sides[side].slug as EntitySlug].table.id),
    ]),
  ) as Record<`${Side}Id`, ReturnType<typeof sideColumn>>;
  return pgTable(name, { ...baseColumns(), ...sides, roleId: uuid("role_id").references(() => builtInOptions(apiOptionListParts, link.roleList.slug).id) }, (table) => {
    const columns = table as unknown as Record<string, PgColumn>;
    const [a, b, role] = [columns[linkIdKey(first)], columns[linkIdKey(second)], columns.roleId] as [PgColumn, PgColumn, PgColumn];
    return [uniqueIndex(`${name}_unique`).on(a, b), ...foreignKeyIndexes(name, [b, role])];
  });
}

export type LinkTable = PgTable & { id: PgColumn; roleId: PgColumn };

export const linkUniqueName = (table: PgTable) => `${getTableConfig(table).name}_unique`;

export function linkSideColumn(table: LinkTable, side: string): PgColumn {
  const column = (table as unknown as Record<string, PgColumn | undefined>)[linkIdKey(side)];
  if (!column) throw new Error(`${getTableConfig(table).name} has no ${side} side`);
  return column;
}
