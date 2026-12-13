import { type EntitySlug, entityTypeOf, type RecordRef } from "@nextrole/shared";
import { and, asc, countDistinct, eq, inArray, notInArray, or, type SQL, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { inBatches, rowParameters } from "../db/batches.js";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import type { EntityRegistration } from "../entities/registration.js";
import { qualified } from "../entities/table.js";
import type { JournalReader, JournalTx, NamedRows } from "../journal/journal.js";
import { recordLinks } from "./table.js";

export interface FirstLink {
  link: RecordRef;
  count: number;
}

export interface LinkHolder {
  type: EntitySlug;
  id: string;
  field: string;
}

export interface RecordLinks {
  read: (db: JournalReader, holderIds: readonly string[]) => Promise<Map<string, Record<string, RecordRef[]>>>;
  write: (tx: JournalTx, holderType: string, holderIds: readonly string[], field: string, links: readonly RecordRef[]) => Promise<string[]>;
  drop: (tx: JournalTx, ids: readonly string[]) => Promise<void>;
  holding: (db: JournalReader, targetId: string) => Promise<LinkHolder[]>;
  count: (db: JournalReader, targetIds: readonly string[], cascaded?: readonly SQL[]) => Promise<number>;
  first: (db: JournalReader, field: string, holderIds: readonly string[]) => Promise<Map<string, FirstLink>>;
  holdersOf: (holderType: string, targetId: string) => SQL;
  named: NamedRows;
}

const tableName = getTableConfig(recordLinks).name;

const asRef = (type: string, id: string) => ({ type, id }) as RecordRef;

export function createRecordLinks(entities: readonly Pick<EntityRegistration, "type" | "table">[]): RecordLinks {
  const tableOf = (slug: unknown) => {
    const found = entities.find((entity) => entity.type.slug === slug);
    return found && getTableConfig(found.table).name;
  };

  return {
    async read(db, holderIds) {
      const byHolder = new Map<string, Record<string, RecordRef[]>>();
      const rows = await inBatches(holderIds, 1, (batch) =>
        db
          .select({ holderId: recordLinks.holderId, field: recordLinks.field, targetType: recordLinks.targetType, targetId: recordLinks.targetId })
          .from(recordLinks)
          .where(inArray(recordLinks.holderId, batch))
          .orderBy(asc(recordLinks.holderId), asc(recordLinks.position), asc(recordLinks.id)),
      );
      for (const row of rows) {
        const fields = byHolder.get(row.holderId) ?? {};
        fields[row.field] = [...(fields[row.field] ?? []), asRef(row.targetType, row.targetId)];
        byHolder.set(row.holderId, fields);
      }
      return byHolder;
    },

    async write(tx, holderType, holderIds, field, links) {
      const current = await inBatches(holderIds, 1, (batch) =>
        tx
          .select({ id: recordLinks.id, holderId: recordLinks.holderId, targetId: recordLinks.targetId, position: recordLinks.position })
          .from(recordLinks)
          .where(and(eq(recordLinks.field, field), inArray(recordLinks.holderId, batch)))
          .orderBy(asc(recordLinks.id))
          .for("update"),
      );
      const placeOf = new Map(links.map((link, index) => [link.id, index]));
      const removed = current.filter((row) => !placeOf.has(row.targetId));
      const moved = current.flatMap((row) => {
        const position = placeOf.get(row.targetId);
        return position !== undefined && position !== row.position ? [{ id: row.id, position }] : [];
      });
      const added = holderIds.flatMap((holderId) =>
        links.flatMap((link, position) =>
          current.some((row) => row.holderId === holderId && row.targetId === link.id) ? [] : [{ holderType, holderId, field, targetType: link.type, targetId: link.id, position }],
        ),
      );
      await inBatches(removed.map((row) => row.id).toSorted(compareKeys), 1, async (batch) => {
        await tx.delete(recordLinks).where(inIdOrder(recordLinks, inArray(recordLinks.id, batch), "update"));
      });
      await inBatches(
        moved.toSorted((a, b) => compareKeys(a.id, b.id)),
        2,
        async (batch) => {
          const places = sql.join(
            batch.map(({ id, position }) => sql`(${id}::uuid, ${position}::int)`),
            sql`, `,
          );
          await tx.execute(sql`UPDATE ${recordLinks} SET position = moved.position, updated_at = now() FROM (VALUES ${places}) AS moved(id, position) WHERE ${qualified(recordLinks.id)} = moved.id`);
        },
      );
      await inBatches(added, rowParameters(recordLinks), async (batch) => {
        await tx.insert(recordLinks).values(batch);
      });
      const movedIds = new Set(moved.map((row) => row.id));
      return [...new Set([...removed, ...current.filter((row) => movedIds.has(row.id)), ...added].map((row) => row.holderId))];
    },

    async drop(tx, ids) {
      await inBatches(ids, 2, async (batch) => {
        await tx.delete(recordLinks).where(inIdOrder(recordLinks, or(inArray(recordLinks.holderId, batch), inArray(recordLinks.targetId, batch)) as SQL, "update"));
      });
    },

    async holding(db, targetId) {
      const rows = await db.select({ type: recordLinks.holderType, id: recordLinks.holderId, field: recordLinks.field }).from(recordLinks).where(eq(recordLinks.targetId, targetId));
      return rows.map((row) => ({ type: row.type as EntitySlug, id: row.id, field: entityTypeOf(row.type)?.fields.find((field) => field.key === row.field)?.label ?? row.field }));
    },

    async count(db, targetIds, cascaded = []) {
      if (targetIds.length === 0) return 0;
      const [row] = await db
        .select({ n: countDistinct(recordLinks.holderId) })
        .from(recordLinks)
        .where(and(or(inArray(recordLinks.targetId, [...targetIds]), ...cascaded.map((ids) => inArray(recordLinks.targetId, ids))), notInArray(recordLinks.holderId, [...targetIds])));
      return row?.n ?? 0;
    },

    async first(db, field, holderIds) {
      const rows = await inBatches(holderIds, 1, (batch) =>
        db
          .selectDistinctOn([recordLinks.holderId], {
            holderId: recordLinks.holderId,
            targetType: recordLinks.targetType,
            targetId: recordLinks.targetId,
            count: sql<number>`count(*) OVER (PARTITION BY ${recordLinks.holderId})::int`,
          })
          .from(recordLinks)
          .where(and(eq(recordLinks.field, field), inArray(recordLinks.holderId, batch)))
          .orderBy(asc(recordLinks.holderId), asc(recordLinks.position), asc(recordLinks.id)),
      );
      return new Map(rows.map((row) => [row.holderId, { link: asRef(row.targetType, row.targetId), count: row.count }]));
    },

    holdersOf: (holderType, targetId) =>
      sql`(SELECT ${qualified(recordLinks.holderId)} FROM ${recordLinks} WHERE ${qualified(recordLinks.targetId)} = ${targetId} AND ${qualified(recordLinks.holderType)} = ${holderType})`,

    async named(_db, rows) {
      return rows.flatMap(({ tableName: name, state }) => {
        if (name !== tableName || state === null) return [];
        const holder = tableOf(state.holder_type);
        const target = tableOf(state.target_type);
        return [
          ...(holder && typeof state.holder_id === "string" ? [{ tableName: holder, ids: [state.holder_id] }] : []),
          ...(target && typeof state.target_id === "string" ? [{ tableName: target, ids: [state.target_id] }] : []),
        ];
      });
    },
  };
}
