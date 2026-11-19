import type { DeclaredFieldKind, FieldDefinition, FieldOfKind } from "../entity-types.js";
import type { EntityRecord } from "../fields/entity-values.js";
import { yearlySalary } from "../fields/salary.js";
import { isEmptyValue } from "../fields/values.js";
import type { Option } from "../option-lists/definition.js";
import type { OptionListRef } from "../option-lists/registry.js";
import type { FilterType } from "./filters.js";
import { lists } from "../copy/lists.js";

export interface ListContext {
  options: (list: OptionListRef) => readonly Option[];
}

export interface ListGrouping {
  groups: (context: ListContext) => { key: string; label: string; color?: GroupColor }[];
  // A record with several keys is a row in each of their groups; with none, in the No group.
  keysOf: (record: EntityRecord) => readonly string[];
  noneLabel: string;
}

// An option's stored color and the list it is in; the list says whether options show their color, and how it reads.
export interface GroupColor {
  list: OptionListRef;
  color: string;
}

export type SortKey = string | number;

type Reader<K extends DeclaredFieldKind, T> = (value: unknown, field: FieldOfKind<K>, record: EntityRecord, context: ListContext) => T;

interface ListKind<K extends DeclaredFieldKind> {
  text: Reader<K, string> | null;
  // Null from the reader is an empty value; a null reader is a kind that does not sort.
  sortKey: Reader<K, SortKey | null> | null;
  sortable?: (field: FieldOfKind<K>) => boolean;
  filter: FilterType | null;
  // What a filter compares, when not the stored value.
  filterValue?: Reader<K, unknown>;
  // Said under the filter's box when what it compares is not what the cell shows.
  filterHint?: string;
  options?: (field: FieldOfKind<K>, context: ListContext) => readonly Option[];
  grouping: ((field: FieldOfKind<K>) => ListGrouping) | null;
  column: boolean;
}

const asText = (value: unknown) => (typeof value === "string" ? value : "");

const textKey = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

const ids = (value: unknown): string[] => (isEmptyValue(value) ? [] : Array.isArray(value) ? value : [value]).filter((id) => typeof id === "string");

const optionOf = (context: ListContext, list: OptionListRef, id: unknown) => context.options(list).find((option) => option.id === id);

const optionsOf = (field: FieldOfKind<"singleOption" | "multiOption">, context: ListContext) =>
  context.options(field.list).toSorted((a, b) => a.position - b.position);

const byOption = (field: FieldOfKind<"singleOption" | "multiOption">): ListGrouping => ({
  groups: (context) => optionsOf(field, context).map((option) => ({ key: option.id, label: option.name, color: { list: field.list, color: option.color } })),
  keysOf: (record) => ids(record.values[field.key]),
  noneLabel: lists.state.noValue(field.label),
});

const checkedKey = "checked";

const byChecked = (field: FieldOfKind<"checkbox">): ListGrouping => ({
  groups: () => [{ key: checkedKey, label: lists.filter.checked }],
  keysOf: (record) => (record.values[field.key] === true ? [checkedKey] : []),
  noneLabel: lists.filter.notChecked,
});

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
  checkbox: { text: null, sortKey: null, filter: "checkbox", grouping: byChecked, column: true },
  singleOption: {
    text: (value, field, _record, context) => optionNames(value, field.list, context),
    sortKey: (value, field, _record, context) => optionOf(context, field.list, value)?.position ?? null,
    filter: "options",
    options: optionsOf,
    grouping: byOption,
    column: true,
  },
  multiOption: {
    text: (value, field, _record, context) => optionNames(value, field.list, context),
    sortKey: null,
    filter: "options",
    options: optionsOf,
    // A record holding several options sits in several groups, so a board could not say which column a dragged card
    // leaves; a kanban should offer single-option fields only.
    grouping: byOption,
    column: true,
  },
  relation: {
    text: (value, _field, record) =>
      ids(value)
        .map((id) => record.related?.[id]?.oneLine ?? "")
        .join("\n"),
    sortKey: (value, _field, record) => textKey(typeof value === "string" ? record.related?.[value]?.oneLine : null),
    sortable: (field) => !field.several,
    filter: null,
    grouping: null,
    column: true,
  },
  salary: { text: null, sortKey: yearlySalary, filter: "number", filterValue: yearlySalary, filterHint: lists.filter.salaryHint, grouping: null, column: true },
};

export function listKindOf(field: FieldDefinition): ListKind<DeclaredFieldKind> {
  return listKinds[field.kind] as ListKind<DeclaredFieldKind>;
}
