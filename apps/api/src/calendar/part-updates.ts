import { type EntityType, type EntityValues, seriesShapeOf } from "@nextrole/shared";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { type RowUpdate, updateChangedRows } from "../db/update.js";
import { kindPart, type Row } from "../entities/kinds.js";
import type { EntityStore } from "../entities/store.js";
import type { JournalTx } from "../journal/journal.js";

export interface PartUpdate {
  id: string;
  values: EntityValues;
}

export async function updatePartRows(tx: JournalTx, store: EntityStore, table: PgTable & { id: PgColumn }, type: EntityType, updates: readonly PartUpdate[]) {
  const { start, end } = seriesShapeOf(type);
  const timeFields = end ? [start, end] : [start];
  const shared = new Map<string, { values: EntityValues; ids: string[] }>();
  const timed: RowUpdate[] = [];
  for (const { id, values } of updates) {
    const rest = Object.fromEntries(Object.entries(values).filter(([key]) => !timeFields.some((field) => field.key === key)));
    if (Object.keys(rest).length > 0) {
      const signature = JSON.stringify(rest);
      const group = shared.get(signature) ?? { values: rest, ids: [] };
      group.ids.push(id);
      shared.set(signature, group);
    }
    const times: Row = Object.assign({}, ...timeFields.filter((field) => Object.hasOwn(values, field.key)).map((field) => kindPart(field).write(field, values[field.key])));
    if (Object.keys(times).length > 0) timed.push({ id, values: times });
  }
  for (const { values, ids } of shared.values()) await store.updateMany(tx, ids, values);
  await updateChangedRows(tx, table, timed);
}
