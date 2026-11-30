import { type FieldDefinition, idsOf } from "@nextrole/shared";
import { asc, getTableName, inArray, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { inBatches, rowParameters } from "../db/batches.js";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import type { JournalTx } from "../journal/journal.js";
import { type ListsContext, optionSource } from "../option-lists/parts.js";
import type { OptionTable } from "../option-lists/store.js";
import type { Row } from "./kinds.js";

export interface LinkSide {
  link: PgTable & { id: PgColumn; recordId: PgColumn };
  other: PgColumn;
  otherKey: "optionId" | "targetId";
}

export async function holdPickedOptions(tx: JournalTx, lists: ListsContext["lists"], fields: readonly FieldDefinition[], values: Row): Promise<boolean> {
  const picked = new Map<OptionTable, Map<string, string[]>>();
  for (const field of fields) {
    if ((field.kind !== "singleOption" && field.kind !== "multiOption") || !Object.hasOwn(values, field.key)) continue;
    const ids = idsOf(values[field.key]);
    if (ids.length === 0) continue;
    const { table } = optionSource(lists, field.list);
    const byList = picked.get(table) ?? new Map<string, string[]>();
    byList.set(field.list, [...(byList.get(field.list) ?? []), ...ids]);
    picked.set(table, byList);
  }
  for (const [table, byList] of [...picked].toSorted(([a], [b]) => compareKeys(getTableName(a), getTableName(b)))) {
    const scopes = [...byList.keys()].map((list) => optionSource(lists, list).scope);
    const inScope = Object.fromEntries(scopes.flatMap((scope, index) => (scope ? [[`in${index}`, sql<boolean>`${scope}`]] : [])));
    const ids = [...new Set([...byList.values()].flat())];
    const found = await tx
      .select({ id: table.id, ...inScope })
      .from(table)
      .where(inArray(table.id, ids))
      .orderBy(asc(table.id))
      .for("key share");
    const held = new Map(found.map((row) => [row.id as string, row as Row]));
    const fits = [...byList.values()].every((listIds, index) =>
      listIds.every((id) => {
        const row = held.get(id);
        return row !== undefined && (scopes[index] === undefined || row[`in${index}`] === true);
      }),
    );
    if (!fits) return false;
  }
  return true;
}

export async function writeLinkRows(tx: JournalTx, { link, other, otherKey }: LinkSide, recordIds: readonly string[], next: readonly string[]): Promise<string[]> {
  const current = (await inBatches(recordIds, 1, (batch) =>
    tx.select({ id: link.id, recordId: link.recordId, otherId: other }).from(link).where(inArray(link.recordId, batch)),
  )) as { id: string; recordId: string; otherId: string }[];
  const removed = current.filter((row) => !next.includes(row.otherId));
  const added = recordIds.flatMap((recordId) =>
    next.filter((otherId) => !current.some((row) => row.recordId === recordId && row.otherId === otherId)).map((otherId) => ({ recordId, [otherKey]: otherId })),
  );
  await inBatches(
    removed.map((row) => row.id).toSorted(compareKeys),
    1,
    async (batch) => {
      await tx.delete(link).where(inIdOrder(link, inArray(link.id, batch), "update"));
    },
  );
  await inBatches(added, rowParameters(link), async (batch) => {
    await tx.insert(link).values(batch as never);
  });
  return [...removed, ...added].map((row) => row.recordId);
}
