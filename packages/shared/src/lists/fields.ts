import type { EntityRecord } from "../fields/entity-values.js";
import type { ResolvedEntityType, ResolvedField } from "../fields/custom-fields.js";
import type { Option } from "../option-lists/definition.js";
import type { FilterType } from "./filters.js";
import { type ListContext, type ListGrouping, listKindOf, type SortKey } from "./kinds.js";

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
}

export function listFieldsOf(type: ResolvedEntityType): readonly ListField[] {
  return type.fields.map((field): ListField => {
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
    };
  });
}
