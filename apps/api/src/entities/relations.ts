import type { CustomFieldDefinition, EntitySlug } from "@jobtracker/shared";
import { inArray, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readDefinitions } from "../custom-fields/store.js";
import type { JournalDb, JournalTx } from "../journal/journal.js";
import type { EntityRegistration } from "./store.js";

type Db = JournalDb | JournalTx;

export type RelationField = CustomFieldDefinition & { kind: "relation" };

// Relation values are record ids in the owning record's `custom` JSONB, so no foreign key holds them; this keeps
// them true. Lock order is the field definitions, then the target rows, then the records that hold the ids.
export interface Relations {
  titles: (db: Db, target: EntitySlug, ids: readonly string[]) => Promise<Map<string, string>>;
  // Holds the rows so none is deleted before the transaction ends.
  hold: (tx: JournalTx, target: EntitySlug, ids: readonly string[]) => Promise<boolean>;
  // Locks the definitions; call it before deleting a record of the type.
  pointingAt: (tx: JournalTx, target: EntitySlug) => Promise<RelationField[]>;
  count: (db: Db, target: EntitySlug, id: string) => Promise<number>;
  strip: (tx: JournalTx, fields: readonly RelationField[], id: string) => Promise<void>;
}

export function createRelations(entities: readonly EntityRegistration[]): Relations {
  const registration = (slug: string) => {
    const found = entities.find((entity) => entity.type.slug === slug);
    if (!found) throw new Error(`no entity table for ${slug}`);
    return found;
  };

  return {
    async titles(db, target, ids) {
      if (ids.length === 0) return new Map();
      const { type, table } = registration(target);
      const title = table[type.titleField];
      if (!title) throw new Error(`${type.slug} has no column for its title field`);
      const rows = (await db
        .select({ id: table.id, title })
        .from(table)
        .where(inArray(table.id, [...ids]))) as { id: string; title: string }[];
      return new Map(rows.map((row) => [row.id, row.title]));
    },

    async hold(tx, target, ids) {
      const { table } = registration(target);
      const found = await tx
        .select({ id: table.id })
        .from(table)
        .where(inArray(table.id, [...ids]))
        .for("key share");
      return found.length === new Set(ids).size;
    },

    async pointingAt(tx, target) {
      const definitions = await readDefinitions(tx, undefined, { lock: true });
      return definitions.filter((field): field is RelationField => field.kind === "relation" && field.target === target);
    },

    async count(db, target, id) {
      const fields = (await readDefinitions(db)).filter((field): field is RelationField => field.kind === "relation" && field.target === target);
      let total = 0;
      for (const field of fields) {
        const { table } = registration(field.entityType);
        const records = sql.identifier(getTableConfig(table).name);
        const key = sql`${field.id}::text`;
        const rows = await db.execute(sql`
          SELECT count(*)::int AS n FROM ${records}
          WHERE id <> ${id}
            AND (custom ->> ${key} = ${id}
              OR (jsonb_typeof(custom -> ${key}) = 'array' AND (custom -> ${key}) ? ${id}::text))`);
        total += Number((rows.rows[0] as { n: number }).n);
      }
      return total;
    },

    async strip(tx, fields, id) {
      for (const field of fields) {
        const records = sql.identifier(getTableConfig(registration(field.entityType).table).name);
        const key = sql`${field.id}::text`;
        // Raw SQL so updatedAt stays: the record did not change, a record it pointed at left.
        if (!field.several) {
          await tx.execute(sql`UPDATE ${records} SET custom = custom - ${key} WHERE custom ->> ${key} = ${id}`);
          continue;
        }
        await tx.execute(sql`
          UPDATE ${records}
          SET custom = CASE WHEN (custom -> ${key}) - ${id}::text = '[]'::jsonb THEN custom - ${key}
                            ELSE jsonb_set(custom, ARRAY[${key}], (custom -> ${key}) - ${id}::text) END
          WHERE jsonb_typeof(custom -> ${key}) = 'array' AND (custom -> ${key}) ? ${id}::text`);
      }
    },
  };
}
