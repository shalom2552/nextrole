import type { EntityRecord, EntityType, EntityValues, FieldDefinition, FieldOfKind, OptionListParts } from "@jobtracker/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { References } from "../db/references.js";
import type { JournalDb, JournalTx } from "../journal/journal.js";
import type { ApiOptionListPart } from "../option-lists/parts.js";
import { kindPart, type Row } from "./kinds.js";
import type { EntityTables, OptionLinkTable } from "./table.js";

export interface EntityRegistration extends EntityTables {
  type: EntityType;
}

// The record was deleted between the route finding it and the write.
export class RecordGone extends Error {}

export interface EntityStore {
  type: EntityType;
  list: (db: JournalDb) => Promise<EntityRecord[]>;
  get: (db: JournalDb | JournalTx, id: string) => Promise<EntityRecord | undefined>;
  create: (tx: JournalTx, values: EntityValues) => Promise<EntityRecord>;
  // `values` holds only the fields that change. Throws RecordGone when the record no longer exists.
  update: (tx: JournalTx, id: string, values: EntityValues) => Promise<EntityRecord>;
  remove: (tx: JournalTx, id: string) => Promise<void>;
  // Other records pointing at this one; its own option links are part of it and do not count.
  references: (db: JournalDb, id: string) => Promise<number>;
}

interface StoreContext {
  lists: OptionListParts<ApiOptionListPart>;
  references: References;
}

type Db = JournalDb | JournalTx;

export function createEntityStore({ type, table, optionLinks }: EntityRegistration, { lists, references }: StoreContext): EntityStore {
  const columnFields = type.fields.filter((field) => field.kind !== "multiOption");
  const linkFields = type.fields.filter((field): field is FieldOfKind<"multiOption"> => field.kind === "multiOption");
  const title = table[type.titleField];
  if (!title) throw new Error(`${type.slug} has no column for its title field`);

  function linkTable(field: FieldDefinition): OptionLinkTable {
    const link = optionLinks.get(field.key);
    if (!link) throw new Error(`${type.slug}.${field.key} has no link table`);
    return link;
  }

  // Each multi option field's option ids per record, in the list's order.
  async function readLinks(db: Db, ids: readonly string[]): Promise<Map<string, Row>> {
    const byRecord = new Map<string, Row>(ids.map((id) => [id, {}]));
    if (ids.length === 0) return byRecord;
    for (const field of linkFields) {
      const link = linkTable(field);
      const options = lists[field.list].table;
      const rows = await db
        .select({ recordId: link.recordId, optionId: link.optionId })
        .from(link)
        .innerJoin(options, eq(link.optionId, options.id))
        .where(inArray(link.recordId, [...ids]))
        .orderBy(asc(options.position), asc(options.name));
      for (const id of ids) (byRecord.get(id) as Row)[field.key] = [];
      for (const row of rows) ((byRecord.get(row.recordId) as Row)[field.key] as string[]).push(row.optionId);
    }
    return byRecord;
  }

  function toRecord(row: Row, links: Row): EntityRecord {
    const merged = { ...row, ...links };
    return {
      id: row.id as string,
      createdAt: (row.createdAt as Date).toISOString(),
      updatedAt: (row.updatedAt as Date).toISOString(),
      values: Object.fromEntries(type.fields.map((field) => [field.key, kindPart(field).read(field, merged)])),
    };
  }

  async function toRecords(db: Db, rows: Row[]): Promise<EntityRecord[]> {
    const links = await readLinks(
      db,
      rows.map((row) => row.id as string),
    );
    return rows.map((row) => toRecord(row, links.get(row.id as string) ?? {}));
  }

  function columnValues(values: EntityValues): Row {
    return Object.assign(
      {},
      ...columnFields.filter((field) => Object.hasOwn(values, field.key)).map((field) => kindPart(field).write(field, values[field.key])),
    );
  }

  async function writeLinks(tx: JournalTx, id: string, values: EntityValues) {
    for (const field of linkFields) {
      if (!Object.hasOwn(values, field.key)) continue;
      const link = linkTable(field);
      const next = values[field.key] as string[];
      const current = (await tx.select({ optionId: link.optionId }).from(link).where(eq(link.recordId, id))).map((row) => row.optionId);
      const removed = current.filter((optionId) => !next.includes(optionId));
      const added = next.filter((optionId) => !current.includes(optionId));
      if (removed.length > 0) await tx.delete(link).where(and(eq(link.recordId, id), inArray(link.optionId, removed)));
      if (added.length > 0) await tx.insert(link).values(added.map((optionId) => ({ recordId: id, optionId })));
    }
  }

  async function get(db: Db, id: string) {
    const rows = (await db.select().from(table).where(eq(table.id, id))) as Row[];
    return (await toRecords(db, rows))[0];
  }

  async function mustGet(db: Db, id: string): Promise<EntityRecord> {
    const record = await get(db, id);
    if (!record) throw new Error(`${type.slug} ${id} vanished during a write`);
    return record;
  }

  return {
    type,

    async list(db) {
      const rows = (await db.select().from(table).orderBy(sql`lower(${title})`, asc(table.id))) as Row[];
      return toRecords(db, rows);
    },

    get,

    async create(tx, values) {
      // Column values depend on the type's fields, so Drizzle cannot type them; parseEntityValues checked them.
      const [row] = (await tx
        .insert(table)
        .values(columnValues(values) as never)
        .returning()) as Row[];
      const id = (row as Row).id as string;
      await writeLinks(tx, id, values);
      return mustGet(tx, id);
    },

    async update(tx, id, values) {
      const updated = await tx
        .update(table)
        .set({ ...columnValues(values), updatedAt: sql`now()` } as never)
        .where(eq(table.id, id))
        .returning({ id: table.id });
      if (updated.length === 0) throw new RecordGone();
      await writeLinks(tx, id, values);
      return mustGet(tx, id);
    },

    async remove(tx, id) {
      await tx.delete(table).where(eq(table.id, id));
    },

    async references(db, id) {
      return references.count(db, table, id);
    },
  };
}
