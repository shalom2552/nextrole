import type { DeclaredFieldKind, FieldDefinition, FieldOfKind } from "../entity-types.js";
import type { EntityRecord } from "../fields/entity-values.js";
import { isEmptyValue } from "../fields/values.js";
import type { Option } from "../option-lists/definition.js";
import type { OptionListRef } from "../option-lists/registry.js";
import type { FilterType } from "./state.js";

export interface ListContext {
  options: (list: OptionListRef) => readonly Option[];
}

export interface ListGrouping {
  groups: (context: ListContext) => { key: string; label: string }[];
  keyOf: (record: EntityRecord) => string | null;
  noneLabel: string;
}

export type SortKey = string | number;

type Reader<K extends DeclaredFieldKind, T> = (value: unknown, field: FieldOfKind<K>, record: EntityRecord, context: ListContext) => T;

interface ListKind<K extends DeclaredFieldKind> {
  text: Reader<K, string> | null;
  // Null from the reader is an empty value; a null reader is a kind that does not sort.
  sortKey: Reader<K, SortKey | null> | null;
  sortable?: (field: FieldOfKind<K>) => boolean;
  filter: FilterType | null;
  grouping: ((field: FieldOfKind<K>) => ListGrouping) | null;
  column: boolean;
}

const asText = (value: unknown) => (typeof value === "string" ? value : "");

const textKey = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

const ids = (value: unknown): string[] => (isEmptyValue(value) ? [] : Array.isArray(value) ? value : [value]).filter((id) => typeof id === "string");

const optionOf = (context: ListContext, list: OptionListRef, id: unknown) => context.options(list).find((option) => option.id === id);

const optionNames = (value: unknown, list: OptionListRef, context: ListContext) =>
  ids(value)
    .map((id) => optionOf(context, list, id)?.name ?? "")
    .join("\n");

// Walks the stored document instead of building a ProseMirror node, which is too slow to run per keystroke.
function docText(node: unknown): string {
  if (typeof node !== "object" || node === null) return "";
  const { type, text, attrs, content } = node as { type?: unknown; text?: unknown; attrs?: { label?: unknown }; content?: unknown };
  if (type === "text") return asText(text);
  if (type === "mention") return asText(attrs?.label);
  if (type === "hardBreak") return "\n";
  if (!Array.isArray(content)) return "";
  // A line break after each block, so words of two paragraphs never join.
  return `${content.map(docText).join("")}\n`;
}

const textKind: ListKind<"text" | "longText" | "url" | "email" | "phone"> = {
  text: asText,
  sortKey: textKey,
  filter: null,
  grouping: null,
  column: true,
};

const listKinds: { [K in DeclaredFieldKind]: ListKind<K> } = {
  text: textKind,
  longText: textKind,
  url: textKind,
  email: textKind,
  phone: textKind,
  richText: { text: docText, sortKey: null, filter: null, grouping: null, column: false },
  number: {
    text: null,
    sortKey: (value) => (typeof value === "number" && Number.isFinite(value) ? value : null),
    filter: "number",
    grouping: null,
    column: true,
  },
  date: {
    text: null,
    // A day and an instant both parse to a time; one field holds only one of the two.
    sortKey: (value) => {
      const time = typeof value === "string" ? Date.parse(value) : Number.NaN;
      return Number.isNaN(time) ? null : time;
    },
    filter: "date",
    grouping: null,
    column: true,
  },
  checkbox: { text: null, sortKey: null, filter: "checkbox", grouping: null, column: true },
  singleOption: {
    text: (value, field, _record, context) => optionNames(value, field.list, context),
    sortKey: (value, field, _record, context) => optionOf(context, field.list, value)?.position ?? null,
    filter: "options",
    grouping: null,
    column: true,
  },
  multiOption: {
    text: (value, field, _record, context) => optionNames(value, field.list, context),
    sortKey: null,
    filter: "options",
    grouping: null,
    column: true,
  },
  relation: {
    text: (value, _field, record) =>
      ids(value)
        .map((id) => record.related?.[id]?.title ?? "")
        .join("\n"),
    sortKey: (value, _field, record) => textKey(typeof value === "string" ? record.related?.[value]?.title : null),
    sortable: (field) => !field.several,
    filter: null,
    grouping: null,
    column: true,
  },
};

export function listKindOf(field: FieldDefinition): ListKind<DeclaredFieldKind> {
  return listKinds[field.kind] as ListKind<DeclaredFieldKind>;
}
