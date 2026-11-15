import type { EntityRecord, EntityType, EntityValues, FieldDefinition, FieldOfKind, LabeledValue } from "@jobtracker/shared";
import { isUuid, mentionTargets, type RichTextDoc } from "@jobtracker/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { References } from "../db/references.js";
import type { JournalDb, JournalTx } from "../journal/journal.js";
import { mentions } from "../mentions/table.js";
import type { ListsContext } from "../option-lists/parts.js";
import { kindPart, type Row, sideTableKinds } from "./kinds.js";
import type { EntityTables, OptionLinkTable, ValueTable } from "./table.js";

export interface EntityRegistration extends EntityTables {
  type: EntityType;
}

export class RecordGone extends Error {}

export class RowGone extends Error {}

export interface EntityStore {
  type: EntityType;
  list: (db: JournalDb) => Promise<EntityRecord[]>;
  get: (db: JournalDb | JournalTx, id: string) => Promise<EntityRecord | undefined>;
  getMany: (db: JournalDb, ids: readonly string[]) => Promise<EntityRecord[]>;
  create: (tx: JournalTx, values: EntityValues) => Promise<EntityRecord>;
  update: (tx: JournalTx, id: string, values: EntityValues) => Promise<EntityRecord>;
  remove: (tx: JournalTx, id: string) => Promise<void>;
  // Other records pointing at this one; its own option links and labeled values are part of it and do not count.
  references: (db: JournalDb, id: string) => Promise<number>;
}

interface StoreContext extends ListsContext {
  references: References;
}

type Db = JournalDb | JournalTx;

export function createEntityStore(
  { type, table, optionLinks, valueTables }: EntityRegistration,
  { lists, references }: StoreContext,
): EntityStore {
  const columnFields = type.fields.filter((field) => !sideTableKinds.has(field.kind));
  const linkFields = type.fields.filter((field): field is FieldOfKind<"multiOption"> => field.kind === "multiOption");
  const valueFields = type.fields.filter((field): field is FieldOfKind<"labeledValues"> => field.kind === "labeledValues");
  const richTextFields = type.fields.filter((field) => field.kind === "richText");
  const title = table[type.titleField];
  if (!title) throw new Error(`${type.slug} has no column for its title field`);

  function linkTable(field: FieldDefinition): OptionLinkTable {
    const link = optionLinks.get(field.key);
    if (!link) throw new Error(`${type.slug}.${field.key} has no link table`);
    return link;
  }

  function valuesOf(field: FieldDefinition): ValueTable {
    const values = valueTables.get(field.key);
    if (!values) throw new Error(`${type.slug}.${field.key} has no value table`);
    return values;
  }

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
    for (const field of valueFields) {
      const values = valuesOf(field);
      const rows = await db
        .select({ id: values.id, recordId: values.recordId, option: values.optionId, value: values.value })
        .from(values)
        .where(inArray(values.recordId, [...ids]))
        .orderBy(asc(values.position), asc(values.id));
      for (const id of ids) (byRecord.get(id) as Row)[field.key] = [];
      for (const { recordId, ...entry } of rows) ((byRecord.get(recordId) as Row)[field.key] as LabeledValue[]).push(entry);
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

  async function writeValues(tx: JournalTx, id: string, values: EntityValues) {
    for (const field of valueFields) {
      if (!Object.hasOwn(values, field.key)) continue;
      const entries = valuesOf(field);
      const next = values[field.key] as LabeledValue[];
      const current = await tx
        .select({ id: entries.id, optionId: entries.optionId, value: entries.value, position: entries.position })
        .from(entries)
        .where(eq(entries.recordId, id));
      const kept = new Set(next.flatMap((entry) => (entry.id ? [entry.id] : [])));
      const currentIds = new Set(current.map((row) => row.id));
      if ([...kept].some((rowId) => !currentIds.has(rowId))) throw new RowGone();
      const removed = current.filter((row) => !kept.has(row.id)).map((row) => row.id);
      if (removed.length > 0) await tx.delete(entries).where(and(eq(entries.recordId, id), inArray(entries.id, removed)));
      const added: (typeof entries.$inferInsert)[] = [];
      for (const [position, entry] of next.entries()) {
        const row = { optionId: entry.option, value: entry.value, position };
        if (!entry.id) {
          added.push({ recordId: id, ...row });
          continue;
        }
        const stored = current.find((candidate) => candidate.id === entry.id);
        if (stored && (stored.optionId !== row.optionId || stored.value !== row.value || stored.position !== row.position)) {
          await tx.update(entries).set(row).where(and(eq(entries.recordId, id), eq(entries.id, entry.id)));
        }
      }
      if (added.length > 0) await tx.insert(entries).values(added);
    }
  }

  async function writeMentions(tx: JournalTx, id: string, record: EntityRecord, values: EntityValues) {
    if (!richTextFields.some((field) => Object.hasOwn(values, field.key))) return;
    const next = new Map<string, { type: string; id: string }>();
    for (const field of richTextFields) {
      const doc = record.values[field.key] as RichTextDoc | null;
      if (doc) for (const target of mentionTargets(doc)) if (target.id !== id && isUuid(target.id)) next.set(target.id, target);
    }
    const current = (await tx.select({ toId: mentions.toId }).from(mentions).where(eq(mentions.fromId, id))).map((row) => row.toId);
    const removed = current.filter((toId) => !next.has(toId));
    const added = [...next.values()].filter((target) => !current.includes(target.id));
    if (removed.length > 0) await tx.delete(mentions).where(and(eq(mentions.fromId, id), inArray(mentions.toId, removed)));
    if (added.length > 0) await tx.insert(mentions).values(added.map((target) => ({ fromType: type.slug, fromId: id, toType: target.type, toId: target.id })));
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

    async getMany(db, ids) {
      if (ids.length === 0) return [];
      const rows = (await db.select().from(table).where(inArray(table.id, [...ids]))) as Row[];
      return toRecords(db, rows);
    },

    async create(tx, values) {
      // Column values depend on the type's fields, so Drizzle cannot type them; parseEntityValues checked them.
      const [row] = (await tx
        .insert(table)
        .values(columnValues(values) as never)
        .returning()) as Row[];
      const id = (row as Row).id as string;
      await writeLinks(tx, id, values);
      await writeValues(tx, id, values);
      const record = await mustGet(tx, id);
      await writeMentions(tx, id, record, values);
      return record;
    },

    async update(tx, id, values) {
      const updated = await tx
        .update(table)
        .set({ ...columnValues(values), updatedAt: sql`now()` } as never)
        .where(eq(table.id, id))
        .returning({ id: table.id });
      if (updated.length === 0) throw new RecordGone();
      await writeLinks(tx, id, values);
      await writeValues(tx, id, values);
      const record = await mustGet(tx, id);
      await writeMentions(tx, id, record, values);
      return record;
    },

    async remove(tx, id) {
      await tx.delete(mentions).where(eq(mentions.fromId, id));
      await tx.delete(table).where(eq(table.id, id));
    },

    async references(db, id) {
      return references.count(db, table, id);
    },
  };
}
