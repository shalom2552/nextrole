import type {
  EntityRecord,
  EntityReferences,
  EntitySlug,
  EntityType,
  EntityValues,
  EntityWriteMode,
  FieldDefinition,
  FieldOfKind,
  ResolvedEntityType,
  RelatedRecord,
  ResolvedField,
} from "@nextrole/shared";
import {
  emptyFieldValue,
  initialListOf,
  isEmptyValue,
  isUuid,
  mentionTargets,
  parseFieldValue,
  recordIdentity,
  resolveEntityType,
  type RichTextDoc,
} from "@nextrole/shared";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { readDefinitions } from "../custom-fields/store.js";
import { merged } from "../custom-fields/values-sql.js";
import type { References } from "../db/references.js";
import { inBatches, rowParameters } from "../db/batches.js";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import { updateChangedMany } from "../db/update.js";
import { Refusal } from "../errors.js";
import type { JournalDb, JournalReader, JournalTx } from "../journal/journal.js";
import { mentions } from "../mentions/table.js";
import { builtInOptions, holdOptions, type ListsContext, optionSource, startingOption } from "../option-lists/parts.js";
import { kindPart, type Row, sideTableKinds } from "./kinds.js";
import type { Relations } from "./relations.js";
import type { Dependent, EntityRegistration } from "./registration.js";
import { createSubtitles } from "./subtitles.js";
import type { OptionLinkTable } from "./table.js";

// Writes from a stale page: the record is gone, an option it picks was deleted, a record a relation value names is gone
// or is not of the field's target type, or a custom field it names was deleted or changed.
export const noSuchRecord = (type: EntityType) => `There is no such ${type.labels.singular}.`;

export class RecordGone extends Refusal {
  constructor(message: string) {
    super(404, message);
  }
}

export class OptionGone extends Refusal {
  constructor() {
    super(409, "An option was deleted since this page was loaded. Reload and try again.");
  }
}

export class FieldGone extends Refusal {
  constructor() {
    super(409, "A field was deleted or changed since this page was loaded. Reload and try again.");
  }
}

class RelationGone extends Refusal {
  constructor() {
    super(409, "A linked record was deleted since this page was loaded, or is not of the right type. Reload and try again.");
  }
}

export interface EntityStore {
  type: EntityType;
  // The type with its custom fields as saved now; read per request, since an undo can change them at any time.
  resolve: (db: JournalReader) => Promise<ResolvedEntityType>;
  list: (db: JournalDb) => Promise<EntityRecord[]>;
  get: (db: JournalReader, id: string, type?: ResolvedEntityType) => Promise<EntityRecord | undefined>;
  getMany: (db: JournalReader, ids: readonly string[], customFields?: readonly ResolvedField[]) => Promise<EntityRecord[]>;
  // As relation values name them, by id, without reading the whole records; a missing id is left out.
  related: (db: JournalReader, ids: readonly string[]) => Promise<Map<string, RelatedRecord>>;
  create: (tx: JournalTx, values: EntityValues) => Promise<EntityRecord>;
  update: (tx: JournalTx, id: string, values: EntityValues) => Promise<EntityRecord>;
  // The same values on several records, in id order; a record gone is left out.
  updateMany: (tx: JournalTx, ids: readonly string[], values: EntityValues) => Promise<EntityRecord[]>;
  remove: (tx: JournalTx, ids: readonly string[]) => Promise<string[]>;
  // What deleting them does to other records; their own option links, and records of the set, do not count.
  references: (db: JournalDb, ids: readonly string[]) => Promise<EntityReferences>;
  // The values with `related` naming the records their relation values point at, for a label written before the write.
  describe: (db: JournalReader, values: EntityValues, type?: ResolvedEntityType) => Promise<Pick<EntityRecord, "values" | "related">>;
  oneLine: (db: JournalReader, record: Pick<EntityRecord, "values" | "related">) => Promise<string>;
}

interface RelationTargets {
  target: EntitySlug;
  ids: string[];
}

interface CustomValues {
  set: Row;
  cleared: string[];
  targets: RelationTargets[];
  // The type's custom fields as locked, so reading the records back does not read them again.
  fields: readonly ResolvedField[];
}

// Runs in the write's transaction after every create and update, however the write was reached, so what a type keeps
// in step with its records (an Application's Stage history) cannot be skipped.
export type AfterWrite = (tx: JournalTx, records: readonly EntityRecord[], values: EntityValues, mode: EntityWriteMode) => Promise<void>;

// `references` leaves out the dependents' foreign keys: those records are deleted with this one, not changed.
interface StoreContext extends ListsContext {
  references: References;
  relations: Relations;
  dependents: readonly Dependent[];
  afterWrite?: AfterWrite;
}

export function createEntityStore(
  registration: EntityRegistration,
  { lists, references, relations, dependents, afterWrite }: StoreContext,
): EntityStore {
  const { type, table, optionLinks } = registration;
  const columnFields = type.fields.filter((field) => !sideTableKinds.has(field.kind));
  const linkFields = type.fields.filter((field): field is FieldOfKind<"multiOption"> => field.kind === "multiOption");
  const richTextFields = type.fields.filter((field) => field.kind === "richText");
  const relationFields = type.fields.filter((field): field is FieldOfKind<"relation"> => field.kind === "relation");
  const builtInKeys = new Set(type.fields.map((field) => field.key));
  const title = registration.title();
  const subtitles = createSubtitles({ lists });

  function linkTable(field: FieldDefinition): OptionLinkTable {
    const link = optionLinks.get(field.key);
    if (!link) throw new Error(`${type.slug}.${field.key} has no link table`);
    return link;
  }

  async function readLinks(db: JournalReader, ids: readonly string[]): Promise<Map<string, Row>> {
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
    return byRecord;
  }

  async function resolve(db: JournalReader, lock = false): Promise<ResolvedEntityType> {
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

  async function toRecords(db: JournalReader, rows: Row[], fields?: readonly ResolvedField[]): Promise<EntityRecord[]> {
    const custom = fields ?? customOf(await resolve(db));
    const links = await readLinks(
      db,
      rows.map((row) => row.id as string),
    );
    const records = rows.map((row) => toRecord(row, links.get(row.id as string) ?? {}, custom));
    await readCustomOptions(db, records, custom);
    await attachRelated(db, records, custom);
    return records;
  }

  // Names the records relation values point at. A value naming a record that is gone or of another type (written
  // outside the app) reads as empty.
  async function attachRelated(db: JournalReader, records: EntityRecord[], custom: readonly ResolvedField[]) {
    const fields = [...relationFields, ...custom.filter((field): field is ResolvedField & FieldOfKind<"relation"> => field.kind === "relation")];
    if (fields.length === 0) return;
    const idsOf = (record: EntityRecord, field: FieldOfKind<"relation">) => {
      const value = record.values[field.key];
      return Array.isArray(value) ? (value as string[]) : typeof value === "string" ? [value] : [];
    };
    const named = new Map<string, RelatedRecord>();
    for (const target of new Set(fields.map((field) => field.target))) {
      const wanted = fields.filter((field) => field.target === target).flatMap((field) => records.flatMap((record) => idsOf(record, field)));
      for (const [id, found] of await relations.related(db, target as EntitySlug, [...new Set(wanted)])) named.set(id, found);
    }
    for (const record of records) {
      const related: Record<string, RelatedRecord> = {};
      for (const field of fields) {
        const known = idsOf(record, field).filter((id) => named.has(id));
        for (const id of known) related[id] = named.get(id) as RelatedRecord;
        record.values[field.key] = field.several ? known : (known[0] ?? null);
      }
      if (Object.keys(related).length > 0) record.related = related;
    }
  }

  // Puts several picked options in their list's order. An id the list no longer has reads as no pick: an undo by id can
  // put one back, since no foreign key holds custom values.
  async function readCustomOptions(db: JournalReader, records: EntityRecord[], custom: readonly ResolvedField[]) {
    for (const field of custom) {
      if (field.kind !== "singleOption" && field.kind !== "multiOption") continue;
      const several = field.kind === "multiOption";
      const picked = (record: EntityRecord) => {
        const value = record.values[field.key];
        return Array.isArray(value) ? (value as string[]) : typeof value === "string" ? [value] : [];
      };
      const ids = [...new Set(records.flatMap(picked))];
      if (ids.length === 0) continue;
      const { table: options, scope } = optionSource(lists, field.list);
      const found = await db
        .select({ id: options.id })
        .from(options)
        .where(and(inArray(options.id, ids), scope))
        .orderBy(asc(options.position), asc(options.name));
      const rank = new Map(found.map((option, index) => [option.id as string, index]));
      for (const record of records) {
        const known = picked(record).filter((id) => rank.has(id));
        record.values[field.key] = several ? known.sort((a, b) => (rank.get(a) as number) - (rank.get(b) as number)) : (known[0] ?? null);
      }
    }
  }

  // Custom values live in the record's `custom` JSONB by definition id; an empty value is no key at all.
  // Checks the custom values against the fields as saved now, with the fields and picked options locked, so a
  // field or option deleted after the request was parsed refuses the write instead of storing a dangling id. The
  // records relation values name are returned for the caller to hold after every option.
  async function customValues(tx: JournalTx, values: EntityValues): Promise<CustomValues | null> {
    const named = Object.keys(values).filter((key) => !builtInKeys.has(key));
    if (named.length === 0) return null;
    const fields = customOf(await resolve(tx, true));
    const set: Row = {};
    const cleared: string[] = [];
    const targets: RelationTargets[] = [];
    for (const key of named) {
      const field = fields.find((candidate) => candidate.key === key);
      if (!field) {
        if (isEmptyValue(values[key])) continue;
        throw new FieldGone();
      }
      const parsed = parseFieldValue(field, values[key]);
      if (!parsed.ok) throw new FieldGone();
      if (isEmptyValue(parsed.value)) cleared.push(key);
      else set[key] = parsed.value;
      if (field.kind === "relation" && !isEmptyValue(parsed.value)) {
        targets.push({ target: field.target as EntitySlug, ids: field.several ? (parsed.value as string[]) : [parsed.value as string] });
      }
      await holdPicked(tx, field, parsed.value);
    }
    return { set, cleared, targets, fields };
  }

  // Everything the write holds before its own row, in the lock order: fields, options, then the records relation
  // values name.
  async function holdBeforeRow(tx: JournalTx, values: EntityValues): Promise<CustomValues | null> {
    const custom = await customValues(tx, values);
    await holdBuiltInOptions(tx, values);
    const builtIn = relationFields.flatMap((field) => {
      const value = values[field.key];
      return Object.hasOwn(values, field.key) && typeof value === "string" ? [{ target: field.target as EntitySlug, ids: [value] }] : [];
    });
    for (const { target, ids } of [...builtIn, ...(custom?.targets ?? [])]) {
      if (!(await relations.hold(tx, target, ids))) throw new RelationGone();
    }
    return custom;
  }

  async function holdPicked(tx: JournalTx, field: FieldDefinition, value: unknown) {
    if (field.kind !== "singleOption" && field.kind !== "multiOption") return;
    const ids = Array.isArray(value) ? (value as string[]) : value === null ? [] : [value as string];
    if (!(await holdOptions(tx, lists, field.list, ids))) throw new OptionGone();
  }

  async function holdBuiltInOptions(tx: JournalTx, values: EntityValues) {
    for (const field of type.fields) if (Object.hasOwn(values, field.key)) await holdPicked(tx, field, values[field.key]);
  }

  // A required field a create leaves empty starts on its list's initial option.
  async function withInitial(tx: JournalTx, values: EntityValues): Promise<EntityValues> {
    const filled = { ...values };
    for (const field of type.fields) {
      const definition = initialListOf(field);
      if (!definition || !isEmptyValue(filled[field.key])) continue;
      const id = await startingOption(tx, lists, definition);
      if (!id) throw new Refusal(400, `${field.label} is required.`, { [field.key]: `${field.label} is required.` });
      filled[field.key] = id;
    }
    return filled;
  }

  function columnValues(values: EntityValues): Row {
    return Object.assign(
      {},
      ...columnFields.filter((field) => Object.hasOwn(values, field.key)).map((field) => kindPart(field).write(field, values[field.key])),
    );
  }

  // The records whose links were added or removed. Link rows of several records go in id order.
  async function writeLinks(tx: JournalTx, ids: readonly string[], values: EntityValues): Promise<Set<string>> {
    const changed = new Set<string>();
    for (const field of linkFields) {
      if (!Object.hasOwn(values, field.key)) continue;
      const link = linkTable(field);
      const next = values[field.key] as string[];
      const current = await inBatches(ids, 1, (batch) =>
        tx.select({ id: link.id, recordId: link.recordId, optionId: link.optionId }).from(link).where(inArray(link.recordId, batch)),
      );
      const removed = current.filter((row) => !next.includes(row.optionId));
      const added = ids.flatMap((recordId) =>
        next.filter((optionId) => !current.some((row) => row.recordId === recordId && row.optionId === optionId)).map((optionId) => ({ recordId, optionId })),
      );
      await inBatches(
        removed.map((row) => row.id).toSorted(compareKeys),
        1,
        async (batch) => {
          await tx.delete(link).where(inIdOrder(link, inArray(link.id, batch), "update"));
        },
      );
      await inBatches(added, rowParameters(link), async (batch) => {
        await tx.insert(link).values(batch);
      });
      for (const { recordId } of [...removed, ...added]) changed.add(recordId);
    }
    return changed;
  }

  async function writeMentions(tx: JournalTx, records: readonly EntityRecord[], values: EntityValues) {
    if (!richTextFields.some((field) => Object.hasOwn(values, field.key))) return;
    const current = await inBatches(
      records.map((record) => record.id),
      1,
      (batch) => tx.select({ id: mentions.id, fromId: mentions.fromId, toId: mentions.toId }).from(mentions).where(inArray(mentions.fromId, batch)),
    );
    const removed: string[] = [];
    const added: (typeof mentions.$inferInsert)[] = [];
    for (const { id, values: written } of records) {
      const next = new Map<string, { type: string; id: string }>();
      for (const field of richTextFields) {
        const doc = written[field.key] as RichTextDoc | null;
        if (doc) for (const target of mentionTargets(doc)) if (target.id !== id && isUuid(target.id)) next.set(target.id, target);
      }
      const own = current.filter((row) => row.fromId === id);
      removed.push(...own.filter((row) => !next.has(row.toId)).map((row) => row.id));
      for (const target of next.values()) {
        if (!own.some((row) => row.toId === target.id)) added.push({ fromType: type.slug, fromId: id, toType: target.type, toId: target.id });
      }
    }
    await inBatches(removed.toSorted(compareKeys), 1, async (batch) => {
      await tx.delete(mentions).where(inIdOrder(mentions, inArray(mentions.id, batch), "update"));
    });
    await inBatches(added, rowParameters(mentions), async (batch) => {
      await tx.insert(mentions).values(batch);
    });
  }

  async function get(db: JournalReader, id: string, resolved?: ResolvedEntityType): Promise<EntityRecord | undefined> {
    const rows = (await db.select().from(table).where(eq(table.id, id))) as Row[];
    return (await toRecords(db, rows, resolved && customOf(resolved)))[0];
  }

  // In the order of `ids`, which a write has locked, so none can be missing.
  async function mustGetMany(db: JournalReader, ids: readonly string[], fields?: readonly ResolvedField[]): Promise<EntityRecord[]> {
    const rows = (await inBatches(ids, 1, (batch) => db.select().from(table).where(inArray(table.id, batch)))) as Row[];
    const byId = new Map((await toRecords(db, rows, fields)).map((record) => [record.id, record]));
    return ids.map((id) => {
      const record = byId.get(id);
      if (!record) throw new Error(`${type.slug} ${id} vanished during a write`);
      return record;
    });
  }

  // Everything the write holds is held once for all the records, then their own rows in id order, then their links.
  async function updateMany(tx: JournalTx, ids: readonly string[], values: EntityValues): Promise<EntityRecord[]> {
    const custom = await holdBeforeRow(tx, values);
    const sorted = [...new Set(ids)].toSorted(compareKeys);
    const written = new Set(await updateChangedMany(tx, table, sorted, { ...columnValues(values), ...(custom && { custom: merged(custom.set, custom.cleared) }) }));
    const unwritten = sorted.filter((id) => !written.has(id));
    const unchanged = new Set(
      (
        await inBatches(unwritten, 1, (batch) => tx.select({ id: table.id }).from(table).where(inArray(table.id, batch)).orderBy(asc(table.id)).for("no key update"))
      ).map((row) => row.id as string),
    );
    const held = sorted.filter((id) => written.has(id) || unchanged.has(id));
    if (held.length === 0) return [];
    const linked = [...(await writeLinks(tx, held, values))].filter((id) => !written.has(id));
    await inBatches(linked, 1, async (batch) => {
      await tx
        .update(table)
        .set({ updatedAt: sql`now()` } as never)
        .where(inIdOrder(table, inArray(table.id, batch)));
    });
    const records = await mustGetMany(tx, held, custom?.fields);
    await writeMentions(tx, records, values);
    await afterWrite?.(tx, records, values, "update");
    return records;
  }

  return {
    type,

    resolve: (db) => resolve(db),

    async list(db) {
      const rows = (await db.select().from(table).orderBy(sql`lower(${title})`, asc(table.id))) as Row[];
      return toRecords(db, rows);
    },

    get,

    related: (db, ids) => relations.related(db, type.slug as EntitySlug, ids),

    async getMany(db, ids, customFields) {
      if (ids.length === 0) return [];
      const rows = (await db.select().from(table).where(inArray(table.id, [...ids]))) as Row[];
      return toRecords(db, rows, customFields);
    },

    async create(tx, given) {
      const values = await withInitial(tx, given);
      const custom = await holdBeforeRow(tx, values);
      // Column values depend on the type's fields, so Drizzle cannot type them; parseEntityValues checked them.
      const [row] = (await tx
        .insert(table)
        .values({ ...columnValues(values), ...(custom && { custom: custom.set }) } as never)
        .returning()) as Row[];
      const id = (row as Row).id as string;
      await writeLinks(tx, [id], values);
      const records = await mustGetMany(tx, [id], custom?.fields);
      await writeMentions(tx, records, values);
      await afterWrite?.(tx, records, values, "create");
      return records[0] as EntityRecord;
    },

    async update(tx, id, values) {
      const [record] = await updateMany(tx, [id], values);
      if (!record) throw new RecordGone(noSuchRecord(type));
      return record;
    },

    updateMany,

    async remove(tx, ids) {
      if (ids.length === 0) return [];
      const pointing = await relations.pointingAt(tx, type.slug as EntitySlug);
      const dependentPointing = [];
      for (const dependent of dependents) dependentPointing.push(await relations.pointingAt(tx, dependent.registration.type.slug as EntitySlug));
      // Two deletes whose records point at each other would each wait for the other's row, so they queue here.
      if ([pointing, ...dependentPointing].some((fields) => fields.length > 0)) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('relation_strip'))`);
      }
      // Its own rows first, in id order, as the delete would take them, so no record joins their dependents before
      // they are read.
      const held = (await tx.select({ id: table.id }).from(table).where(inArray(table.id, [...ids])).orderBy(asc(table.id)).for("update")).map(
        (row) => row.id as string,
      );
      if (held.length === 0) return [];
      const going: string[][] = [];
      for (const { registration: dependent, column } of dependents) {
        const rows = await tx.select({ id: dependent.table.id }).from(dependent.table).where(inArray(column, held)).orderBy(asc(dependent.table.id)).for("update");
        going.push(rows.map((row) => row.id as string));
      }
      // The rows (and the dependents their delete takes with them) before their mention rows, as a notes save takes them.
      await tx.delete(table).where(inArray(table.id, held));
      await tx.delete(mentions).where(inIdOrder(mentions, inArray(mentions.fromId, [...held, ...going.flat()]), "update"));
      await relations.strip(tx, pointing, held);
      for (const [index, fields] of dependentPointing.entries()) await relations.strip(tx, fields, going[index] ?? []);
      return held;
    },

    async references(db, ids) {
      const deleted: EntityReferences["deleted"] = [];
      for (const { registration: dependent, column } of dependents) {
        const [row] = await db.select({ count: count() }).from(dependent.table).where(inArray(column, [...ids]));
        if (row && row.count > 0) deleted.push({ type: dependent.type.slug as EntitySlug, count: row.count });
      }
      const going = dependents.map((dependent) => dependent.column);
      return { removedFrom: (await references.count(db, table, ids)) + (await relations.count(db, type.slug as EntitySlug, ids, going)), deleted };
    },

    async describe(db, values, resolved) {
      const record: EntityRecord = { id: "", createdAt: "", updatedAt: "", values: { ...values } };
      await attachRelated(db, [record], customOf(resolved ?? (await resolve(db))));
      return { values: { ...values }, ...(record.related && { related: record.related }) };
    },

    async oneLine(db, record) {
      if (type.subtitleField === undefined) return recordIdentity(type, record).oneLine;
      return recordIdentity(type, { ...record, subtitleText: await subtitles.one(db, type, record.values) }).oneLine;
    },
  };
}
