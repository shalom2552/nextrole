import type { ListField } from "./fields.js";

export function columnFields(fields: readonly ListField[]): readonly ListField[] {
  const listable = fields.filter((field) => field.column);
  return [...listable.filter((field) => field.title), ...listable.filter((field) => !field.title)];
}

const shownByDefault = (field: ListField) => field.title || (!field.hidden && (field.field?.custom?.showInTable ?? true));

// Null is the default set: built-ins the type does not hide plus custom fields with "Show in table". The title always shows.
export function visibleFields(columns: readonly string[] | null, fields: readonly ListField[]): readonly ListField[] {
  return columnFields(fields).filter((field) => (columns === null ? shownByDefault(field) : field.title || columns.includes(field.key)));
}

const keysOf = (shown: readonly ListField[]) => shown.filter((field) => !field.title).map((field) => field.key);

export function isDefaultColumns(columns: readonly string[] | null, fields: readonly ListField[]): boolean {
  const shown = keysOf(visibleFields(columns, fields));
  const byDefault = keysOf(visibleFields(null, fields));
  return shown.length === byDefault.length && shown.every((key, index) => key === byDefault[index]);
}

// Shows or hides one column. Landing back on the default set gives null, so the list reads as unchanged again and
// keeps following "Show in table".
export function toggleColumn(columns: readonly string[] | null, fields: readonly ListField[], key: string): readonly string[] | null {
  const shown = keysOf(visibleFields(columns, fields));
  const next = shown.includes(key) ? shown.filter((other) => other !== key) : [...shown, key];
  const ordered = keysOf(columnFields(fields)).filter((other) => next.includes(other));
  return isDefaultColumns(ordered, fields) ? null : ordered;
}
