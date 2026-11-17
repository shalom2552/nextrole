import type { EntityRecord } from "../fields/entity-values.js";
import type { ResolvedEntityType, ResolvedField } from "../fields/custom-fields.js";
import type { Option } from "../option-lists/definition.js";
import type { FilterType } from "./filters.js";
import { type ListContext, type ListGrouping, listKindOf, type SortKey } from "./kinds.js";
import type { ListSort, SortDirection } from "./state.js";

export interface ListField {
  key: string;
  label: string;
  // Null leaves room for a target that is not a field, such as tags.
  field: ResolvedField | null;
  title: boolean;
  text: ((record: EntityRecord, context: ListContext) => string) | null;
  sortKey: ((record: EntityRecord, context: ListContext) => SortKey | null) | null;
  filter: FilterType | null;
  filterValue: (record: EntityRecord, context: ListContext) => unknown;
  filterHint?: string;
  options: ((context: ListContext) => readonly Option[]) | null;
  grouping: ListGrouping | null;
  column: boolean;
  // Left out of the default columns (`EntityType.list`), still offered.
  hidden?: true;
  // The field the list opens sorted by, and which way, when it is not the title A to Z (`EntityType.list`).
  opensOn?: SortDirection;
}

// Not a field: when a record last changed, to sort by.
export const updatedKey = "updatedAt";

const updated: ListField = {
  key: updatedKey,
  label: "Updated",
  field: null,
  title: false,
  text: null,
  sortKey: (record) => Date.parse(record.updatedAt) || null,
  filter: null,
  filterValue: (record) => record.updatedAt,
  options: null,
  grouping: null,
  column: false,
};

export function listFieldsOf(type: ResolvedEntityType): readonly ListField[] {
  const hidden: readonly string[] = type.list?.hiddenColumns ?? [];
  const fields = type.fields.map((field): ListField => {
    const kind = listKindOf(field);
    const { text, sortKey, filterValue, options } = kind;
    const sortable = sortKey !== null && (kind.sortable?.(field) ?? true);
    return {
      key: field.key,
      label: field.label,
      field,
      title: field.key === type.titleField,
      text: text && type.searchable.includes(field.key) ? (record, context) => text(record.values[field.key], field, record, context) : null,
      sortKey: sortable ? (record, context) => sortKey(record.values[field.key], field, record, context) : null,
      filter: kind.filter,
      filterValue: filterValue
        ? (record, context) => filterValue(record.values[field.key], field, record, context)
        : (record) => record.values[field.key],
      ...(kind.filterHint !== undefined && { filterHint: kind.filterHint }),
      options: options ? (context) => options(field, context) : null,
      grouping: kind.grouping?.(field) ?? null,
      column: kind.column,
      ...(hidden.includes(field.key) && { hidden: true as const }),
    };
  });
  const opens = type.list?.sort;
  return [...fields, updated].map((field) => (field.key === opens?.field ? { ...field, opensOn: opens.direction } : field));
}

// The order a list opens on and falls back to: the field marked `opensOn`, else the title A to Z.
export function openingSort(fields: readonly ListField[]): ListSort | null {
  const marked = fields.find((field) => field.opensOn);
  if (marked?.opensOn) return { field: marked.key, direction: marked.opensOn };
  const title = fields.find((field) => field.title);
  return title ? { field: title.key, direction: "asc" } : null;
}
