import type { EntityRecord } from "../fields/entity-values.js";
import type { ResolvedEntityType, ResolvedField } from "../fields/custom-fields.js";
import type { Option } from "../option-lists/definition.js";
import type { FilterType } from "./filters.js";
import { byMonth, type ListContext, type ListGrouping, listKindOf, type SortKey } from "./kinds.js";
import type { ListSort, SortDirection } from "./state.js";
import { lists } from "../copy/lists.js";

export interface ListField {
  key: string;
  label: string;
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
  opensOn?: SortDirection;
  boardDefault?: true;
}

export const updatedKey = "updatedAt";

const updated: ListField = {
  key: updatedKey,
  label: lists.state.updated,
  field: null,
  title: false,
  text: null,
  sortKey: (record) => Date.parse(record.updatedAt) || null,
  filter: "date",
  filterValue: (record) => record.updatedAt,
  options: null,
  grouping: byMonth(lists.state.noValue(lists.state.updated), (record) => record.updatedAt),
  column: false,
};

export function listFieldsOf(type: ResolvedEntityType): readonly ListField[] {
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
    };
  });
  const opens = type.list?.sort;
  const board = type.list?.kanban;
  return [...fields, updated].map((field) => ({
    ...field,
    ...(field.key === opens?.field && { opensOn: opens.direction }),
    ...(field.key === board && { boardDefault: true as const }),
  }));
}

export const groupHidesColumn = (fields: readonly ListField[], group: string | null): string | null =>
  group !== null && !fields.find((field) => field.key === group)?.grouping?.byTime ? group : null;

export function boardFields(fields: readonly ListField[]): readonly ListField[] {
  return fields.filter((field) => field.grouping?.dropValue);
}

export const canBeBoard = (fields: readonly ListField[]) => boardFields(fields).length > 0;

export function boardGroup(fields: readonly ListField[], group: string | null): string | null {
  const board = boardFields(fields);
  return (board.find((field) => field.key === group) ?? board.find((field) => field.boardDefault) ?? board[0])?.key ?? null;
}

export function openingSort(fields: readonly ListField[]): ListSort | null {
  const marked = fields.find((field) => field.opensOn);
  if (marked?.opensOn) return { field: marked.key, direction: marked.opensOn };
  const title = fields.find((field) => field.title);
  return title ? { field: title.key, direction: "asc" } : null;
}
