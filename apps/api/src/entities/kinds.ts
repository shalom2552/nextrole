import type { DeclaredFieldKind, FieldDefinition, FieldOfKind, RichText } from "@jobtracker/shared";
import { ilike, type SQL, sql } from "drizzle-orm";
import { boolean, date, doublePrecision, type PgColumn, type PgColumnBuilderBase, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { snakeCase } from "../db/columns.js";
import { builtInOptions, type ListsContext } from "../option-lists/parts.js";
import { richTextColumns, richTextTextKey, richTextValues } from "../rich-text/columns.js";
import type { EntityTables } from "./table.js";

export type Row = Record<string, unknown>;

export interface KindContext extends ListsContext {
  required: boolean;
}

export interface MatchContext extends ListsContext {
  tables: EntityTables;
}

type Match<K extends DeclaredFieldKind> = (field: FieldOfKind<K>, context: MatchContext, pattern: string) => SQL;

interface KindPart<K extends DeclaredFieldKind> {
  columns: (field: FieldOfKind<K>, context: KindContext) => Record<string, PgColumnBuilderBase>;
  write: (field: FieldOfKind<K>, value: unknown) => Row;
  read: (field: FieldOfKind<K>, row: Row) => unknown;
  match: Match<K> | null;
}

function column(tables: EntityTables, key: string): PgColumn {
  const found = tables.table[key];
  if (!found) throw new Error(`no column for ${key}`);
  return found;
}

const plainText: KindPart<"text" | "longText" | "url" | "email" | "phone"> = {
  columns: (field, { required }) => {
    const column = text(snakeCase(field.key));
    return { [field.key]: required ? column.notNull() : column };
  },
  write: (field, value) => ({ [field.key]: value }),
  read: (field, row) => row[field.key] ?? null,
  match: (field, { tables }, pattern) => ilike(column(tables, field.key), pattern),
};

const asIs: Pick<KindPart<DeclaredFieldKind>, "write" | "read"> = {
  write: (field, value) => ({ [field.key]: value }),
  read: (field, row) => row[field.key] ?? null,
};

export const kindParts: { [K in DeclaredFieldKind]: KindPart<K> } = {
  text: plainText,
  longText: plainText,
  url: plainText,
  email: plainText,
  phone: plainText,
  richText: {
    columns: (field) => richTextColumns(field.key),
    write: (field, value) => richTextValues(field.key, value as RichText | null),
    read: (field, row) => row[field.key] ?? null,
    match: (field, { tables }, pattern) => ilike(column(tables, richTextTextKey(field.key)), pattern),
  },
  number: { columns: (field) => ({ [field.key]: doublePrecision(snakeCase(field.key)) }), ...asIs, match: null },
  date: {
    columns: (field) => ({
      [field.key]: field.time
        ? timestamp(snakeCase(field.key), { withTimezone: true, mode: "date" })
        : date(snakeCase(field.key), { mode: "string" }),
    }),
    write: (field, value) => ({ [field.key]: field.time && typeof value === "string" ? new Date(value) : value }),
    read: (field, row) => {
      const value = row[field.key] ?? null;
      return value instanceof Date ? value.toISOString() : value;
    },
    match: null,
  },
  checkbox: { columns: (field) => ({ [field.key]: boolean(snakeCase(field.key)).notNull().default(false) }), ...asIs, match: null },
  singleOption: {
    columns: (field, { lists }) => ({
      [field.key]: uuid(`${snakeCase(field.key)}_id`).references(() => builtInOptions(lists, field.list).id),
    }),
    ...asIs,
    match: (field, { tables, lists }, pattern) => {
      const options = builtInOptions(lists, field.list);
      return sql`${column(tables, field.key)} in (select ${options.id} from ${options} where ${ilike(options.name, pattern)})`;
    },
  },
  // Kept in the type's link table for the field (see `optionLinkTable`); the store reads and writes the links.
  multiOption: {
    columns: () => ({}),
    write: () => ({}),
    read: (field, row) => row[field.key] ?? [],
    match: (field, { tables, lists }, pattern) => {
      const link = tables.link(field.key);
      const options = builtInOptions(lists, field.list);
      return sql`exists (select 1 from ${link} join ${options} on ${options.id} = ${link.optionId} where ${link.recordId} = ${tables.table.id} and ${ilike(options.name, pattern)})`;
    },
  },
  // Custom only: the record ids sit in its `custom` JSONB, so a type has no column to declare (see `Relations`).
  relation: {
    columns: () => ({}),
    write: () => ({}),
    read: (field, row) => row[field.key] ?? (field.several ? [] : null),
    match: null,
  },
  // Kept in the type's value table for the field (see `labeledValueTable`); the store reads and writes the entries.
  labeledValues: {
    columns: () => ({}),
    write: () => ({}),
    read: (field, row) => row[field.key] ?? [],
    match: (field, { tables }, pattern) => {
      const values = tables.values(field.key);
      return sql`exists (select 1 from ${values} where ${values.recordId} = ${tables.table.id} and ${ilike(values.value, pattern)})`;
    },
  },
};

export const sideTableKinds: ReadonlySet<DeclaredFieldKind> = new Set(["multiOption", "labeledValues"]);

export function kindPart(field: FieldDefinition): KindPart<DeclaredFieldKind> {
  return kindParts[field.kind] as KindPart<DeclaredFieldKind>;
}
