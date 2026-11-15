import type {
  EntityRecord,
  EntitySlug,
  EntityType,
  EntityValues,
  FieldDefinition,
  FieldOfKind,
  LabeledValue,
  ResolvedEntityType,
  RelatedRecord,
  ResolvedField,
} from "@jobtracker/shared";
import { emptyFieldValue, isUuid, mentionTargets, parseFieldValue, resolveEntityType, type RichTextDoc } from "@jobtracker/shared";
import { and, asc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { readDefinitions } from "../custom-fields/store.js";
import type { References } from "../db/references.js";
import type { JournalDb, JournalTx } from "../journal/journal.js";
import { mentions } from "../mentions/table.js";
import { builtInOptions, type ListsContext, optionSource } from "../option-lists/parts.js";
import { kindPart, type Row, sideTableKinds } from "./kinds.js";
import type { Relations } from "./relations.js";
import type { EntityTables, OptionLinkTable, ValueTable } from "./table.js";

export interface EntityRegistration extends EntityTables {
  type: EntityType;
}

export class RecordGone extends Error {}

export class RowGone extends Error {}

export class OptionGone extends Error {}

export class FieldGone extends Error {}

// A record a relation value names is gone, or is not of the field's target type.
export class RelationGone extends Error {}

export interface EntityStore {
  type: EntityType;
  // The type with its custom fields as saved now; read per request, since an undo can change them at any time.
  resolve: (db: JournalDb | JournalTx) => Promise<ResolvedEntityType>;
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
  relations: Relations;
}

type Db = JournalDb | JournalTx;

// Custom values live in the record's `custom` JSONB by definition id; an empty value is no key at all.
const isEmpty = (value: unknown) => value === null || value === false || (Array.isArray(value) && value.length === 0);

export function createEntityStore(
  { type, table, optionLinks, valueTables }: EntityRegistration,
  { lists, references, relations }: StoreContext,
): EntityStore {
  const columnFields = type.fields.filter((field) => !sideTableKinds.has(field.kind));
  const linkFields = type.fields.filter((field): field is FieldOfKind<"multiOption"> => field.kind === "multiOption");
  const valueFields = type.fields.filter((field): field is FieldOfKind<"labeledValues"> => field.kind === "labeledValues");
  const richTextFields = type.fields.filter((field) => field.kind === "richText");
  const builtInKeys = new Set(type.fields.map((field) => field.key));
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
      const options = builtInOptions(lists, field.list);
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

  async function resolve(db: Db, lock = false): Promise<ResolvedEntityType> {
    return resolveEntityType(type, await readDefinitions(db, type.slug as EntitySlug, { lock }));
  }

  const customOf = (resolved: ResolvedEntityType) => resolved.fields.filter((field) => field.custom !== null);

  function toRecord(row: Row, links: Row, custom: readonly ResolvedField[]): EntityRecord {
    const merged = { ...row, ...links };
    const stored = (row.custom ?? {}) as Row;
    return {
      id: row.id as string,
      createdAt: (row.createdAt as Date).toISOString(),
      updatedAt: (row.updatedAt as Date).toISOString(),
      values: {
        ...Object.fromEntries(type.fields.map((field) => [field.key, kindPart(field).read(field, merged)])),
        ...Object.fromEntries(custom.map((field) => [field.key, stored[field.key] ?? emptyFieldValue(field)])),
      },
    };
  }

  async function toRecords(db: Db, rows: Row[]): Promise<EntityRecord[]> {
    const custom = customOf(await resolve(db));
    const links = await readLinks(
      db,
      rows.map((row) => row.id as string),
    );
    const records = rows.map((row) => toRecord(row, links.get(row.id as string) ?? {}, custom));
    await orderCustomOptions(db, records, custom);
    await attachRelated(db, records, custom);
    return records;
  }

  // Names the records relation values point at. A value naming a record that is gone or of another type (an undo can
  // leave one, since nothing holds the id) reads as empty.
  async function attachRelated(db: Db, records: EntityRecord[], custom: readonly ResolvedField[]) {
    const fields = custom.filter((field): field is ResolvedField & FieldOfKind<"relation"> => field.kind === "relation");
    if (fields.length === 0) return;
    const idsOf = (record: EntityRecord, field: FieldOfKind<"relation">) => {
      const value = record.values[field.key];
      return Array.isArray(value) ? (value as string[]) : typeof value === "string" ? [value] : [];
    };
    const titles = new Map<string, string>();
    for (const target of new Set(fields.map((field) => field.target))) {
      const wanted = fields.filter((field) => field.target === target).flatMap((field) => records.flatMap((record) => idsOf(record, field)));
      for (const [id, title] of await relations.titles(db, target as EntitySlug, [...new Set(wanted)])) titles.set(id, title);
    }
    for (const record of records) {
      const related: Record<string, RelatedRecord> = {};
      for (const field of fields) {
        const known = idsOf(record, field).filter((id) => titles.has(id));
        for (const id of known) related[id] = { id, title: titles.get(id) as string };
        record.values[field.key] = field.several ? known : (known[0] ?? null);
      }
      if (Object.keys(related).length > 0) record.related = related;
    }
  }

  async function orderCustomOptions(db: Db, records: EntityRecord[], custom: readonly ResolvedField[]) {
    for (const field of custom) {
      if (field.kind !== "multiOption") continue;
      const ids = [...new Set(records.flatMap((record) => record.values[field.key] as string[]))];
      if (ids.length === 0) continue;
      const { table: options, scope } = optionSource(lists, field.list);
      const found = await db
        .select({ id: options.id })
        .from(options)
        .where(and(inArray(options.id, ids), scope))
        .orderBy(asc(options.position), asc(options.name));
      const rank = new Map(found.map((option, index) => [option.id as string, index]));
      for (const record of records) {
        const picked = record.values[field.key] as string[];
        record.values[field.key] = [...picked].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0));
      }
    }
  }

  // Checks the custom values against the fields as saved now, with the fields and picked options locked, so a
  // field or option deleted after the request was parsed refuses the write instead of storing a dangling id.
  async function customValues(tx: JournalTx, values: EntityValues): Promise<{ set: Row; cleared: string[] } | null> {
    const named = Object.keys(values).filter((key) => !builtInKeys.has(key));
    if (named.length === 0) return null;
    const fields = customOf(await resolve(tx, true));
    const set: Row = {};
    const cleared: string[] = [];
    for (const key of named) {
      const field = fields.find((candidate) => candidate.key === key);
      if (!field) {
        if (isEmpty(values[key])) continue;
        throw new FieldGone();
      }
      const parsed = parseFieldValue(field, values[key]);
      if (!parsed.ok) throw new FieldGone();
      if (isEmpty(parsed.value)) cleared.push(key);
      else set[key] = parsed.value;
      if (field.kind === "relation" && !isEmpty(parsed.value)) {
        const ids = field.several ? (parsed.value as string[]) : [parsed.value as string];
        if (!(await relations.hold(tx, field.target as EntitySlug, ids))) throw new RelationGone();
      }
      if (field.kind !== "singleOption" && field.kind !== "multiOption") continue;
      if (isEmpty(parsed.value)) continue;
      const ids = field.kind === "multiOption" ? (parsed.value as string[]) : [parsed.value as string];
      const { table: options, scope } = optionSource(lists, field.list);
      const found = await tx.select({ id: options.id }).from(options).where(and(inArray(options.id, ids), scope)).for("key share");
      if (found.length !== ids.length) throw new OptionGone();
    }
    return { set, cleared };
  }

  function customUpdate(custom: { set: Row; cleared: string[] }): SQL {
    const kept = custom.cleared.reduce<SQL>((current, key) => sql`(${current} - ${key}::text)`, sql`${table.custom}`);
    return sql`${kept} || ${JSON.stringify(custom.set)}::jsonb`;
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

  async function get(db: Db, id: string): Promise<EntityRecord | undefined> {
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

    resolve: (db) => resolve(db),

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
      const custom = await customValues(tx, values);
      // Column values depend on the type's fields, so Drizzle cannot type them; parseEntityValues checked them.
      const [row] = (await tx
        .insert(table)
        .values({ ...columnValues(values), ...(custom && { custom: custom.set }) } as never)
        .returning()) as Row[];
      const id = (row as Row).id as string;
      await writeLinks(tx, id, values);
      await writeValues(tx, id, values);
      const record = await mustGet(tx, id);
      await writeMentions(tx, id, record, values);
      return record;
    },

    async update(tx, id, values) {
      const custom = await customValues(tx, values);
      const updated = await tx
        .update(table)
        .set({ ...columnValues(values), ...(custom && { custom: customUpdate(custom) }), updatedAt: sql`now()` } as never)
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
      const pointing = await relations.pointingAt(tx, type.slug as EntitySlug);
      // Two deletes whose records point at each other would each wait for the other's row, so they queue here.
      if (pointing.length > 0) await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('relation_strip'))`);
      await tx.delete(mentions).where(eq(mentions.fromId, id));
      await tx.delete(table).where(eq(table.id, id));
      await relations.strip(tx, pointing, id);
    },

    async references(db, id) {
      return (await references.count(db, table, id)) + (await relations.count(db, type.slug as EntitySlug, id));
    },
  };
}
