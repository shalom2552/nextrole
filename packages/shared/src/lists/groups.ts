import type { EntityRecord } from "../fields/entity-values.js";
import type { GroupColor, ListContext, ListGrouping } from "./kinds.js";
import type { SortDirection } from "./state.js";

export interface ListGroup<Row = EntityRecord> {
  key: string | null;
  label: string | null;
  color?: GroupColor;
  refusesDrops?: true;
  opensAt?: true;
  rows: readonly Row[];
}

export const noneGroupKey = "~none";

export const groupKeyOf = (key: string | null) => key ?? noneGroupKey;

export function groupRecords(records: readonly EntityRecord[], grouping: ListGrouping | null, context: ListContext, sorted: SortDirection | null, today: string): ListGroup[] {
  if (!grouping) return [{ key: null, label: null, rows: records }];
  const groups = grouping.groups(context, records, sorted, today).map((group) => ({ ...group, rows: [] as EntityRecord[] }));
  const rowsOf = new Map(groups.map((group) => [group.key, group.rows]));
  const none: EntityRecord[] = [];
  for (const record of records) {
    const into = new Set<EntityRecord[]>();
    for (const key of grouping.keysOf(record, context, today)) {
      const rows = rowsOf.get(key);
      if (rows) into.add(rows);
    }
    for (const rows of into.size > 0 ? into : [none]) rows.push(record);
  }
  return [...groups, { key: null, label: grouping.noneLabel, rows: none }];
}
