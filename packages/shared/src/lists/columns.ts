import type { ListField } from "./fields.js";
import { isSameKeys, toggleKey } from "./keys.js";

export function columnFields(fields: readonly ListField[]): readonly ListField[] {
  const listable = fields.filter((field) => field.column);
  return [...listable.filter((field) => field.title), ...listable.filter((field) => !field.title)];
}

const shownByDefault = (field: ListField) => field.title || (field.field?.custom?.showInTable ?? !field.columnOff);

export function visibleFields(columns: readonly string[] | null, fields: readonly ListField[]): readonly ListField[] {
  return columnFields(fields).filter((field) => (columns === null ? shownByDefault(field) : field.title || columns.includes(field.key)));
}

const keysOf = (shown: readonly ListField[]) => shown.filter((field) => !field.title).map((field) => field.key);

export function isDefaultColumns(columns: readonly string[] | null, fields: readonly ListField[]): boolean {
  return isSameKeys(keysOf(visibleFields(columns, fields)), keysOf(visibleFields(null, fields)));
}

export function toggleColumn(columns: readonly string[] | null, fields: readonly ListField[], key: string): readonly string[] | null {
  const ordered = toggleKey(keysOf(visibleFields(columns, fields)), keysOf(columnFields(fields)), key);
  return isDefaultColumns(ordered, fields) ? null : ordered;
}
