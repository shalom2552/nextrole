import { type CustomFieldDefinition, type EntitySlug, idsOf, isRecord, type RelatedRecord } from "@nextrole/shared";
import { asc, inArray, type SQL, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn } from "drizzle-orm/pg-core";
import { readDefinitions } from "../custom-fields/store.js";
import { customFieldDefinitions } from "../custom-fields/table.js";
import { holds, stripped } from "../custom-fields/values-sql.js";
import { inIdOrder } from "../db/lock-order.js";
import { anyOf, staying } from "../db/references.js";
import type { JournalReader, JournalTx, NamedRows } from "../journal/journal.js";
import { createRecordLinks, type RecordLinks } from "../record-links/store.js";
import { type EntityRegistration, recordLockOrder, recordsTable, registrationOf, relatedRecords } from "./registration.js";

type RelationField = CustomFieldDefinition & { kind: "relation" };

export interface HeldTargets {
  target: EntitySlug;
  ids: readonly string[];
}

export interface Relations {
  related: (db: JournalReader, target: EntitySlug, ids: readonly string[]) => Promise<Map<string, RelatedRecord>>;
  hold: (tx: JournalTx, targets: readonly HeldTargets[]) => Promise<boolean>;
  pointingAt: (tx: JournalTx, targets: readonly EntitySlug[]) => Promise<Map<EntitySlug, RelationField[]>>;
  count: (db: JournalReader, target: EntitySlug, ids: readonly string[], going?: readonly PgColumn[]) => Promise<number>;
  holding: (db: JournalReader, target: string, id: string) => Promise<{ type: EntitySlug; id: string; field: string }[]>;
  strip: (tx: JournalTx, fields: readonly RelationField[], ids: readonly string[]) => Promise<void>;
  named: NamedRows;
  links: RecordLinks;
}

const definitionsTable = getTableConfig(customFieldDefinitions).name;

export function createRelations(entities: readonly EntityRegistration[]): Relations {
  const registration = (slug: string) => registrationOf(entities, slug);
  const lockOrder = recordLockOrder(entities);
  const links = createRecordLinks(entities);

  async function holders(db: JournalReader, target: string, ids: readonly string[], select: SQL, going: readonly PgColumn[] = []) {
    const fields = (await readDefinitions(db)).filter((field): field is RelationField => field.kind === "relation" && field.target === target);
    const found: { type: EntitySlug; field: RelationField; rows: unknown[] }[] = [];
    for (const field of fields) {
      const owner = registration(field.entityType);
      const rows = await db.execute(
        sql`SELECT ${select} FROM ${recordsTable(owner)} WHERE id NOT IN ${anyOf(ids)} AND ${holds(field.id, ids)}${staying(going, getTableConfig(owner.table).name, ids)}`,
      );
      found.push({ type: field.entityType, field, rows: rows.rows });
    }
    return found;
  }

  return {
    async related(db, target, ids) {
      if (ids.length === 0) return new Map();
      return new Map((await relatedRecords(registration(target), db, ids)).map((record) => [record.id, record]));
    },

    async hold(tx, targets) {
      for (const { type, table } of lockOrder) {
        const ids = [...new Set(targets.filter(({ target }) => target === type.slug).flatMap((held) => held.ids))];
        if (ids.length === 0) continue;
        const found = await tx.select({ id: table.id }).from(table).where(inArray(table.id, ids)).orderBy(asc(table.id)).for("key share");
        if (found.length !== ids.length) return false;
      }
      return true;
    },

    async pointingAt(tx, targets) {
      const relationFields = (await readDefinitions(tx, undefined, { lock: true })).filter((field): field is RelationField => field.kind === "relation");
      return new Map(targets.map((target) => [target, relationFields.filter((field) => field.target === target)]));
    },

    async count(db, target, ids, going = []) {
      const found = await holders(db, target, ids, sql`count(*)::int AS n`, going);
      const cascaded = going.map((column) => sql`(SELECT id FROM ${column.table} WHERE ${column} IN ${anyOf(ids)})`);
      return found.reduce((total, { rows }) => total + Number((rows[0] as { n: number }).n), await links.count(db, ids, cascaded));
    },

    async holding(db, target, id) {
      const found = await holders(db, target, [id], sql`id`);
      return [...found.flatMap(({ type, field, rows }) => (rows as { id: string }[]).map((row) => ({ type, id: row.id, field: field.label }))), ...(await links.holding(db, id))];
    },

    async named(db, rows) {
      const definitions = new Map((await readDefinitions(db)).map((definition) => [definition.id, definition]));
      for (const { tableName, rowId, state } of rows) {
        if (tableName !== definitionsTable) continue;
        if (state === null) definitions.delete(rowId);
        else definitions.set(rowId, { id: rowId, entityType: state.entity_type, kind: state.kind, ...(isRecord(state.settings) ? state.settings : {}) } as CustomFieldDefinition);
      }
      const fields = [...definitions.values()].filter((field): field is RelationField => field.kind === "relation");
      const linked = await links.named(db, rows);
      const named = rows.flatMap(({ tableName, state }) => {
        const owner = entities.find((entity) => getTableConfig(entity.table).name === tableName);
        const custom = state?.custom;
        if (!owner || !isRecord(custom)) return [];
        return fields
          .filter((field) => field.entityType === owner.type.slug)
          .flatMap((field) => {
            const ids = idsOf(custom[field.id]);
            return ids.length > 0 ? [{ tableName: getTableConfig(registration(field.target).table).name, ids }] : [];
          });
      });
      return [...named, ...linked];
    },

    async strip(tx, fields, ids) {
      if (ids.length === 0) return;
      for (const field of fields) {
        const records = recordsTable(registration(field.entityType));
        await tx.execute(sql`UPDATE ${records} SET custom = ${stripped(field.id, ids)} WHERE ${inIdOrder(records, holds(field.id, ids))}`);
      }
    },

    links,
  };
}
