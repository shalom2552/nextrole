import { blockType, type EntityType, type ExportRow, isRecord, taskDayField, taskType } from "@nextrole/shared";

type TableRows = Readonly<Record<string, readonly ExportRow[]>>;

export interface LinkTables {
  links: string;
  views: string;
  holders: ReadonlyMap<EntityType, string>;
}

const oldLinks = [
  { column: "application_id", field: "application", target: "applications" },
  { column: "contact_id", field: "contact", target: "contacts" },
] as const;

const oldFields: readonly unknown[] = oldLinks.map(({ field }) => field);
const linksOf = (type: EntityType) => type.fields.find((field) => field.kind === "recordLinks")?.key ?? "links";
const ownsLinks = (type: EntityType, row: ExportRow) => type !== blockType || row.series_id == null;

function linkRows(type: EntityType, rows: readonly ExportRow[]): ExportRow[] {
  return rows.flatMap((row) => {
    if (!ownsLinks(type, row)) return [];
    const targets = oldLinks.filter(({ column }) => typeof row[column] === "string");
    return targets.map(({ column, target }, position) => ({ holder_type: type.slug, holder_id: row.id, field: linksOf(type), target_type: target, target_id: row[column], position }));
  });
}

function keysOf(keys: unknown, links: string): unknown {
  if (!Array.isArray(keys)) return keys;
  return [...new Set(keys.map((key) => (oldFields.includes(key) ? links : key)))];
}

function filtersOf(filters: unknown, links: string): unknown {
  if (!Array.isArray(filters)) return filters;
  const first = filters.findIndex((filter) => isRecord(filter) && oldFields.includes(filter.field));
  return filters.flatMap((filter, index) => {
    if (!isRecord(filter) || !oldFields.includes(filter.field)) return [filter];
    return index === first ? [{ ...filter, field: links }] : [];
  });
}

function taskState(state: unknown): unknown {
  if (!isRecord(state)) return state;
  const links = linksOf(taskType);
  const read = (key: string, of: (value: unknown, links: string) => unknown) => (Object.hasOwn(state, key) ? { [key]: of(state[key], links) } : {});
  const sort = isRecord(state.sort) && oldFields.includes(state.sort.field) ? { sort: { field: taskDayField.key, direction: "asc" } } : {};
  const group = oldFields.includes(state.group) ? { group: null, hiddenColumns: [] } : {};
  return { ...state, ...read("columns", keysOf), ...read("cardFields", keysOf), ...read("filters", filtersOf), ...sort, ...group };
}

export function withOlderLinks(tables: TableRows, names: LinkTables): TableRows {
  if (Object.hasOwn(tables, names.links)) return tables;
  const links = [...names.holders].flatMap(([type, name]) => linkRows(type, tables[name] ?? []));
  const views = tables[names.views]?.map((row) => (row.entity_type === taskType.slug ? { ...row, state: taskState(row.state) } : row));
  return { ...tables, [names.links]: links, ...(views && { [names.views]: views }) };
}
