import type { DeclaredFieldKind, FieldDefinition, FieldOfKind, OptionListParts, RichText } from "@jobtracker/shared";
import { boolean, date, doublePrecision, type PgColumnBuilderBase, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { snakeCase } from "../db/columns.js";
import type { ApiOptionListPart } from "../option-lists/parts.js";
import { richTextColumns, richTextValues } from "../rich-text/columns.js";

export type Row = Record<string, unknown>;

export interface KindContext {
  required: boolean;
  lists: OptionListParts<ApiOptionListPart>;
}

interface KindPart<K extends DeclaredFieldKind> {
  columns: (field: FieldOfKind<K>, context: KindContext) => Record<string, PgColumnBuilderBase>;
  write: (field: FieldOfKind<K>, value: unknown) => Row;
  read: (field: FieldOfKind<K>, row: Row) => unknown;
}

const plainText: KindPart<"text" | "longText" | "url" | "email" | "phone"> = {
  columns: (field, { required }) => {
    const column = text(snakeCase(field.key));
    return { [field.key]: required ? column.notNull() : column };
  },
  write: (field, value) => ({ [field.key]: value }),
  read: (field, row) => row[field.key] ?? null,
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
  },
  number: { columns: (field) => ({ [field.key]: doublePrecision(snakeCase(field.key)) }), ...asIs },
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
  },
  checkbox: { columns: (field) => ({ [field.key]: boolean(snakeCase(field.key)).notNull().default(false) }), ...asIs },
  singleOption: {
    columns: (field, { lists }) => ({
      [field.key]: uuid(`${snakeCase(field.key)}_id`).references(() => lists[field.list].table.id),
    }),
    ...asIs,
  },
  // Kept in the type's link table for the field (see `optionLinkTable`); the store reads and writes the links.
  multiOption: {
    columns: () => ({}),
    write: () => ({}),
    read: (field, row) => row[field.key] ?? [],
  },
  // Kept in the type's value table for the field (see `labeledValueTable`); the store reads and writes the entries.
  labeledValues: {
    columns: () => ({}),
    write: () => ({}),
    read: (field, row) => row[field.key] ?? [],
  },
};

export const sideTableKinds: ReadonlySet<DeclaredFieldKind> = new Set(["multiOption", "labeledValues"]);

export function kindPart(field: FieldDefinition): KindPart<DeclaredFieldKind> {
  return kindParts[field.kind] as KindPart<DeclaredFieldKind>;
}
