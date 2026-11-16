import type { EntityRecord } from "../fields/entity-values.js";
import type { GroupColor, ListContext, ListGrouping } from "./kinds.js";

// A null key is the records with no value. An ungrouped list is one group with neither key nor label, so every view
// walks its rows the same way.
export interface ListGroup<Row = EntityRecord> {
  key: string | null;
  label: string | null;
  color?: GroupColor;
  rows: readonly Row[];
}

// Every declared group is kept even when empty, since a board shows them all; a key no group declares (an option
// since deleted) reads as no value. A record with several keys is a row in each of their groups.
export function groupRecords(records: readonly EntityRecord[], grouping: ListGrouping | null, context: ListContext): ListGroup[] {
  if (!grouping) return [{ key: null, label: null, rows: records }];
  const groups = grouping.groups(context).map((group) => ({ ...group, rows: [] as EntityRecord[] }));
  const rowsOf = new Map(groups.map((group) => [group.key, group.rows]));
  const none: EntityRecord[] = [];
  for (const record of records) {
    // A Set, so a value stored twice still makes one row.
    const into = new Set<EntityRecord[]>();
    for (const key of grouping.keysOf(record)) {
      const rows = rowsOf.get(key);
      if (rows) into.add(rows);
    }
    for (const rows of into.size > 0 ? into : [none]) rows.push(record);
  }
  return [...groups, { key: null, label: grouping.noneLabel, rows: none }];
}
