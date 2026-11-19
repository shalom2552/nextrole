import { type CustomFieldDefinition, type EntitySlug, isRecord, type RelatedRecord, relatedRecord } from "@nextrole/shared";
import { asc, inArray, type SQL, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn } from "drizzle-orm/pg-core";
import { readDefinitions } from "../custom-fields/store.js";
import { customFieldDefinitions } from "../custom-fields/table.js";
import { holds, stripped } from "../custom-fields/values-sql.js";
import { inIdOrder } from "../db/lock-order.js";
import { staying } from "../db/references.js";
import type { JournalReader, JournalTx, NamedRows } from "../journal/journal.js";
import { type EntityRegistration, recordsTable, registrationOf } from "./registration.js";

type RelationField = CustomFieldDefinition & { kind: "relation" };

// Relation values are record ids in the owning record's `custom` JSONB, so no foreign key holds them; this keeps
// them true. Lock order is the field definitions, then the target rows, then the records that hold the ids.
export interface Relations {
  // The records by id as a relation value names them; a missing id is left out.
  related: (db: JournalReader, target: EntitySlug, ids: readonly string[]) => Promise<Map<string, RelatedRecord>>;
  // Holds the rows so none is deleted before the transaction ends.
  hold: (tx: JournalTx, target: EntitySlug, ids: readonly string[]) => Promise<boolean>;
  // Locks the definitions; call it before deleting a record of the type.
  pointingAt: (tx: JournalTx, target: EntitySlug) => Promise<RelationField[]>;
  count: (db: JournalReader, target: EntitySlug, id: string, going?: readonly PgColumn[]) => Promise<number>;
  holding: (db: JournalReader, target: string, id: string) => Promise<{ type: EntitySlug; id: string; field: string }[]>;
  strip: (tx: JournalTx, fields: readonly RelationField[], id: string) => Promise<void>;
  // The records a journaled row's relation values name, for undo to hold.
  named: NamedRows;
}

const definitionsTable = getTableConfig(customFieldDefinitions).name;

export function createRelations(entities: readonly EntityRegistration[]): Relations {
  const registration = (slug: string) => registrationOf(entities, slug);

  // Per relation field pointing at the type, the rows of its records holding the id, the record itself left out.
  async function holders(db: JournalReader, target: string, id: string, select: SQL, going: readonly PgColumn[] = []) {
    const fields = (await readDefinitions(db)).filter((field): field is RelationField => field.kind === "relation" && field.target === target);
    const found: { type: EntitySlug; field: RelationField; rows: unknown[] }[] = [];
    for (const field of fields) {
      const owner = registration(field.entityType);
      const rows = await db.execute(
        sql`SELECT ${select} FROM ${recordsTable(owner)} WHERE id <> ${id} AND ${holds(field.id, id)}${staying(going, getTableConfig(owner.table).name, id)}`,
      );
      found.push({ type: field.entityType, field, rows: rows.rows });
    }
    return found;
  }

  return {
    async related(db, target, ids) {
      if (ids.length === 0) return new Map();
      const found = registration(target);
      const { table, type } = found;
      const title = found.title();
      // The one-line name's second part (an Application's Role), so a chip tells two at one Organization apart.
      const second = type.nameSecond === undefined ? sql`NULL` : (table[type.nameSecond] as PgColumn);
      const rows = (await db
        .select({ id: table.id, title, second })
        .from(table)
        .where(inArray(table.id, [...ids]))) as { id: string; title: string; second: unknown }[];
      const valuesOf = (row: (typeof rows)[number]) => (type.nameSecond === undefined ? {} : { [type.nameSecond]: row.second });
      return new Map(rows.map((row) => [row.id, relatedRecord(type, { id: row.id, title: row.title, values: valuesOf(row) })]));
    },

    async hold(tx, target, ids) {
      const { table } = registration(target);
      const found = await tx
        .select({ id: table.id })
        .from(table)
        .where(inArray(table.id, [...ids]))
        .orderBy(asc(table.id))
        .for("key share");
      return found.length === new Set(ids).size;
    },

    async pointingAt(tx, target) {
      const definitions = await readDefinitions(tx, undefined, { lock: true });
      return definitions.filter((field): field is RelationField => field.kind === "relation" && field.target === target);
    },

    async count(db, target, id, going = []) {
      const found = await holders(db, target, id, sql`count(*)::int AS n`, going);
      return found.reduce((total, { rows }) => total + Number((rows[0] as { n: number }).n), 0);
    },

    async holding(db, target, id) {
      const found = await holders(db, target, id, sql`id`);
      return found.flatMap(({ type, field, rows }) => (rows as { id: string }[]).map((row) => ({ type, id: row.id, field: field.label })));
    },

    // Field definitions as the change leaves them: a change that turns a field into a relation brings back its values.
    async named(db, rows) {
      const definitions = new Map((await readDefinitions(db)).map((definition) => [definition.id, definition]));
      for (const { tableName, rowId, state } of rows) {
        if (tableName !== definitionsTable) continue;
        if (state === null) definitions.delete(rowId);
        else definitions.set(rowId, { id: rowId, entityType: state.entity_type, kind: state.kind, ...(isRecord(state.settings) ? state.settings : {}) } as CustomFieldDefinition);
      }
      const fields = [...definitions.values()].filter((field): field is RelationField => field.kind === "relation");
      return rows.flatMap(({ tableName, state }) => {
        const owner = entities.find((entity) => getTableConfig(entity.table).name === tableName);
        const custom = state?.custom;
        if (!owner || !isRecord(custom)) return [];
        return fields
          .filter((field) => field.entityType === owner.type.slug)
          .flatMap((field) => {
            const value = custom[field.id];
            const ids = (Array.isArray(value) ? value : [value]).filter((id): id is string => typeof id === "string");
            return ids.length > 0 ? [{ tableName: getTableConfig(registration(field.target).table).name, ids }] : [];
          });
      });
    },

    async strip(tx, fields, id) {
      for (const field of fields) {
        const records = recordsTable(registration(field.entityType));
        await tx.execute(sql`UPDATE ${records} SET custom = ${stripped(field.id, id)} WHERE ${inIdOrder(records, holds(field.id, id))}`);
      }
    },
  };
}
