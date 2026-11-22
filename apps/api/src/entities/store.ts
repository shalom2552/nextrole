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
  copy,
  emptyFieldValue,
  hasStartingValue,
  initialListOf,
  isEmptyValue,
  isUuid,
  leavesNoneOf,
  mentionTargets,
  parseFieldValue,
  recordIdentity,
  relatedRecord,
  resolveEntityType,
  type RichTextDoc,
  startingValue,
  titleFieldOf,
} from "@nextrole/shared";
import { and, asc, count, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { readDefinitions } from "../custom-fields/store.js";
import { merged } from "../custom-fields/values-sql.js";
import { anyOf, type References } from "../db/references.js";
import { inBatches, rowParameters } from "../db/batches.js";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import { updateChangedMany } from "../db/update.js";
import { Refusal } from "../errors.js";
import type { JournalDb, JournalReader, JournalTx } from "../journal/journal.js";
import { mentions } from "../mentions/table.js";
import { builtInOptions, holdOptions, type ListsContext, optionSource, startingOption } from "../option-lists/parts.js";
import { hasColumn, kindPart, type Row } from "./kinds.js";
import type { Relations } from "./relations.js";
import type { Dependent, EntityRegistration } from "./registration.js";
import { createSubtitles } from "./subtitles.js";
import { type GoingTargets, type Sweep, sweepConditions } from "./sweeps.js";
import type { OptionLinkTable } from "./table.js";

export const noSuchRecord = (type: EntityType) => copy.server.records.noRecordError(type.labels);

export class RecordGone extends Refusal {
  constructor(message: string) {
    super(404, message);
  }
}

export class OptionGone extends Refusal {
  constructor() {
    super(409, copy.server.records.optionGoneError);
  }
}

export class FieldGone extends Refusal {
  constructor() {
    super(409, copy.server.records.fieldGoneError);
  }
}

class RelationGone extends Refusal {
  constructor() {
    super(409, copy.server.records.relationGoneError);
  }
}

export interface EntityStore {
  type: EntityType;
  resolve: (db: JournalReader) => Promise<ResolvedEntityType>;
  list: (db: JournalDb) => Promise<EntityRecord[]>;
  get: (db: JournalReader, id: string, type?: ResolvedEntityType) => Promise<EntityRecord | undefined>;
  getMany: (db: JournalReader, ids: readonly string[], customFields?: readonly ResolvedField[]) => Promise<EntityRecord[]>;
  listWhere: (db: JournalReader, where: SQL) => Promise<EntityRecord[]>;
  related: (db: JournalReader, ids: readonly string[]) => Promise<Map<string, RelatedRecord>>;
  create: (tx: JournalTx, values: EntityValues) => Promise<EntityRecord>;
  update: (tx: JournalTx, id: string, values: EntityValues) => Promise<EntityRecord>;
  updateMany: (tx: JournalTx, ids: readonly string[], values: EntityValues) => Promise<EntityRecord[]>;
  remove: (tx: JournalTx, ids: readonly string[]) => Promise<string[]>;
  references: (db: JournalDb, ids: readonly string[]) => Promise<EntityReferences>;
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
  fields: readonly ResolvedField[];
}

export type AfterWrite = (tx: JournalTx, records: readonly EntityRecord[], values: EntityValues, mode: EntityWriteMode) => Promise<void>;

interface StoreContext extends ListsContext {
  references: References;
  relations: Relations;
  dependents: readonly Dependent[];
  sweeps: readonly Sweep[];
  now: () => Date;
  afterWrite?: AfterWrite;
}

interface SideTable {
  field: FieldDefinition;
  link: PgTable & { id: PgColumn; recordId: PgColumn };
  other: PgColumn;
  otherKey: "optionId" | "targetId";
}

export function createEntityStore(
  registration: EntityRegistration,
  { lists, references, relations, dependents, sweeps, now, afterWrite }: StoreContext,
): EntityStore {
  const { type, table, optionLinks } = registration;
  const columnFields = type.fields.filter(hasColumn);
  const linkFields = type.fields.filter((field): field is FieldOfKind<"multiOption"> => field.kind === "multiOption");
  const richTextFields = type.fields.filter((field) => field.kind === "richText");
  const relationFields = type.fields.filter((field): field is FieldOfKind<"relation"> => field.kind === "relation");
  const severalRelations = relationFields.filter((field) => field.several);
  const builtInKeys = new Set(type.fields.map((field) => field.key));
  const derived = Object.entries(type.derived ?? {}).flatMap(([key, derive]) => (derive ? [{ key, derive }] : []));
  const computedTitle = titleFieldOf(type)?.computed === true;
  const readers = type.fields.flatMap((field) => {
    const read = registration.computed?.[field.key];
    if (field.computed && !read && !type.derived?.[field.key]) throw new Error(`${type.slug}.${field.key} is computed by nothing`);
    return read ? [{ field, read }] : [];
  });
  for (const key of Object.keys(registration.computed ?? {})) {
    if (!readers.some(({ field }) => field.key === key && field.computed)) throw new Error(`${type.slug}.${key} is not a computed field`);
  }
  const title = registration.title();
  const subtitles = createSubtitles({ lists });

  function linkTable(field: FieldDefinition): OptionLinkTable {
    const link = optionLinks.get(field.key);
    if (!link) throw new Error(`${type.slug}.${field.key} has no link table`);
    return link;
  }

  const sideTables: SideTable[] = [
    ...linkFields.map((field) => {
      const link = linkTable(field);
      return { field, link, other: link.optionId, otherKey: "optionId" as const };
    }),
    ...severalRelations.map((field) => {
      const link = registration.relationLink(field.key);
      return { field, link, other: link.targetId, otherKey: "targetId" as const };
    }),
  ];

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
    for (const field of severalRelations) {
      const link = registration.relationLink(field.key);
      const rows = await inBatches(ids, 1, (batch) => db.select({ recordId: link.recordId, targetId: link.targetId }).from(link).where(inArray(link.recordId, batch)));
      for (const id of ids) (byRecord.get(id) as Row)[field.key] = [];
      for (const row of rows) ((byRecord.get(row.recordId) as Row)[field.key] as string[]).push(row.targetId);
    }
    return byRecord;
  }

  function withDerived(record: EntityRecord): EntityRecord {
    for (const { key, derive } of derived) record.values[key] = derive(record) ?? null;
    return record;
  }

  function listOrder(): SQL[] {
    const sort = type.list?.sort;
    const column = sort && table[sort.field];
    if (!computedTitle || !column) return [sql`lower(${title})`, asc(table.id)];
    return [sort.direction === "desc" ? desc(column) : asc(column), asc(table.id)];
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

  async function readComputed(db: JournalReader, records: EntityRecord[]) {
    for (const { field, read } of readers) {
      const found = await read(
        db,
        records.map((record) => record.id),
      );
      for (const record of records) record.values[field.key] = kindPart(field).read(field, { [field.key]: found.get(record.id) });
    }
  }

  async function toRecords(db: JournalReader, rows: Row[], fields?: readonly ResolvedField[]): Promise<EntityRecord[]> {
    const custom = fields ?? customOf(await resolve(db));
    const links = await readLinks(
      db,
      rows.map((row) => row.id as string),
    );
    const records = rows.map((row) => toRecord(row, links.get(row.id as string) ?? {}, custom));
    await readComputed(db, records);
    await readCustomOptions(db, records, custom);
    await attachRelated(db, records, custom);
    return records.map(withDerived);
  }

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
    const rank = new Map([...named.keys()].map((id, index) => [id, index]));
    const byName = (a: string, b: string) => (rank.get(a) as number) - (rank.get(b) as number);
    for (const record of records) {
      const related: Record<string, RelatedRecord> = {};
      for (const field of fields) {
        const known = idsOf(record, field).filter((id) => named.has(id));
        for (const id of known) related[id] = named.get(id) as RelatedRecord;
        record.values[field.key] = !field.several ? (known[0] ?? null) : severalRelations.includes(field) ? known.toSorted(byName) : known;
      }
      if (Object.keys(related).length > 0) record.related = related;
    }
  }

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

  async function holdBeforeRow(tx: JournalTx, values: EntityValues): Promise<CustomValues | null> {
    const custom = await customValues(tx, values);
    await holdBuiltInOptions(tx, values);
    const builtIn = relationFields.flatMap((field) => {
      const value = values[field.key];
      if (!Object.hasOwn(values, field.key)) return [];
      const ids = Array.isArray(value) ? (value as string[]) : typeof value === "string" ? [value] : [];
      return ids.length > 0 ? [{ target: field.target as EntitySlug, ids }] : [];
    });
    const byTarget = new Map<EntitySlug, string[]>();
    for (const { target, ids } of [...builtIn, ...(custom?.targets ?? [])]) byTarget.set(target, [...(byTarget.get(target) ?? []), ...ids]);
    for (const [target, ids] of [...byTarget].toSorted(([a], [b]) => compareKeys(a, b))) {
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

  async function withInitial(tx: JournalTx, values: EntityValues): Promise<EntityValues> {
    const filled = { ...values };
    const at = now();
    for (const field of type.fields) {
      if (hasStartingValue(field) && isEmptyValue(filled[field.key])) filled[field.key] = startingValue(field, at);
      const definition = initialListOf(field);
      if (!definition || !isEmptyValue(filled[field.key])) continue;
      const id = await startingOption(tx, lists, definition);
      if (!id) throw new Refusal(400, copy.server.records.requiredError(field.label), { [field.key]: copy.server.records.requiredError(field.label) });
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

  async function writeLinks(tx: JournalTx, ids: readonly string[], values: EntityValues): Promise<Set<string>> {
    const changed = new Set<string>();
    for (const { field, link, other, otherKey } of sideTables) {
      if (!Object.hasOwn(values, field.key)) continue;
      const next = values[field.key] as string[];
      const current = (await inBatches(ids, 1, (batch) =>
        tx.select({ id: link.id, recordId: link.recordId, otherId: other }).from(link).where(inArray(link.recordId, batch)),
      )) as { id: string; recordId: string; otherId: string }[];
      const removed = current.filter((row) => !next.includes(row.otherId));
      const added = ids.flatMap((recordId) =>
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

  async function mustGetMany(db: JournalReader, ids: readonly string[], fields?: readonly ResolvedField[]): Promise<EntityRecord[]> {
    const rows = (await inBatches(ids, 1, (batch) => db.select().from(table).where(inArray(table.id, batch)))) as Row[];
    const byId = new Map((await toRecords(db, rows, fields)).map((record) => [record.id, record]));
    return ids.map((id) => {
      const record = byId.get(id);
      if (!record) throw new Error(`${type.slug} ${id} vanished during a write`);
      return record;
    });
  }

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
    refuseUnlinked(records, values);
    await writeMentions(tx, records, values);
    await afterWrite?.(tx, records, values, "update");
    return records;
  }

  function refuseUnlinked(records: readonly EntityRecord[], values: EntityValues) {
    const rule = type.atLeastOne;
    if (!rule || !records.some((record) => leavesNoneOf(type, record.values))) return;
    const emptied = rule.keys.filter((key) => Object.hasOwn(values, key) && isEmptyValue(values[key]));
    throw new Refusal(400, rule.message, Object.fromEntries(emptied.map((key) => [key, rule.message])));
  }

  return {
    type,

    resolve: (db) => resolve(db),

    async list(db) {
      const rows = (await db.select().from(table).orderBy(...listOrder())) as Row[];
      return toRecords(db, rows);
    },

    async listWhere(db, where) {
      const rows = (await db.select().from(table).where(where).orderBy(...listOrder())) as Row[];
      return toRecords(db, rows);
    },

    get,

    async related(db, ids) {
      if (!computedTitle) return relations.related(db, type.slug as EntitySlug, ids);
      const rows = (await inBatches(ids, 1, (batch) => db.select().from(table).where(inArray(table.id, batch)))) as Row[];
      return new Map((await toRecords(db, rows, [])).map((record) => [record.id, relatedRecord(type, record)]));
    },

    async getMany(db, ids, customFields) {
      if (ids.length === 0) return [];
      const rows = (await db.select().from(table).where(inArray(table.id, [...ids]))) as Row[];
      return toRecords(db, rows, customFields);
    },

    async create(tx, given) {
      const values = await withInitial(tx, given);
      const custom = await holdBeforeRow(tx, values);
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
      const sweptPointing = [];
      for (const sweep of sweeps) sweptPointing.push(await relations.pointingAt(tx, sweep.registration.type.slug as EntitySlug));
      if ([pointing, ...dependentPointing, ...sweptPointing].some((fields) => fields.length > 0)) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('relation_strip'))`);
      }
      const held = (await tx.select({ id: table.id }).from(table).where(inArray(table.id, [...ids])).orderBy(asc(table.id)).for("update")).map(
        (row) => row.id as string,
      );
      if (held.length === 0) return [];
      const going: string[][] = [];
      for (const { registration: dependent, column } of dependents) {
        const rows = await tx.select({ id: dependent.table.id }).from(dependent.table).where(inArray(column, held)).orderBy(asc(dependent.table.id)).for("update");
        going.push(rows.map((row) => row.id as string));
      }
      const goingIds = new Map<string, string[]>([[type.slug, held]]);
      for (const [index, { registration: dependent }] of dependents.entries()) {
        goingIds.set(dependent.type.slug, [...(goingIds.get(dependent.type.slug) ?? []), ...(going[index] ?? [])]);
      }
      const goingTargets: GoingTargets = (target) => {
        const found = goingIds.get(target);
        return found && found.length > 0 ? anyOf(found) : null;
      };
      const linked: { table: EntityRegistration["table"]; unlinked: SQL; ids: string[] }[] = [];
      for (const sweep of sweeps) {
        const { table: records } = sweep.registration;
        const { going: linkedToGoing, unlinked } = sweepConditions(sweep, goingTargets);
        const rows = await tx.select({ id: records.id }).from(records).where(linkedToGoing).orderBy(asc(records.id)).for("update");
        linked.push({ table: records, unlinked, ids: rows.map((row) => row.id as string) });
      }
      await tx.delete(table).where(inArray(table.id, held));
      const swept: string[][] = [];
      for (const { table: records, unlinked, ids: candidates } of linked) {
        const rows = candidates.length === 0 ? [] : await tx.delete(records).where(and(inArray(records.id, candidates), unlinked)).returning({ id: records.id });
        swept.push(rows.map((row) => row.id as string));
      }
      await tx.delete(mentions).where(inIdOrder(mentions, inArray(mentions.fromId, [...held, ...going.flat(), ...swept.flat()]), "update"));
      await relations.strip(tx, pointing, held);
      for (const [index, fields] of dependentPointing.entries()) await relations.strip(tx, fields, going[index] ?? []);
      for (const [index, fields] of sweptPointing.entries()) await relations.strip(tx, fields, swept[index] ?? []);
      return held;
    },

    async references(db, ids) {
      const deleted: EntityReferences["deleted"] = [];
      for (const { registration: dependent, column } of dependents) {
        const [row] = await db.select({ count: count() }).from(dependent.table).where(inArray(column, [...ids]));
        if (row && row.count > 0) deleted.push({ type: dependent.type.slug as EntitySlug, count: row.count });
      }
      const going = dependents.map((dependent) => dependent.column);
      const own = anyOf(ids);
      const goingTargets: GoingTargets = (target) => {
        if (target === type.slug) return own;
        const of = dependents.filter(({ registration: dependent }) => dependent.type.slug === target);
        const [first] = of;
        if (!first) return null;
        return sql`(SELECT id FROM ${first.registration.table} WHERE ${sql.join(
          of.map(({ column }) => inArray(column, [...ids])),
          sql` OR `,
        )})`;
      };
      let kept = 0;
      for (const sweep of sweeps) {
        const all = sweepConditions(sweep, goingTargets);
        const direct = sweepConditions(sweep, (target) => (target === type.slug ? own : null)).going;
        const swept = sweep.registration.table;
        const [row] = await db
          .select({
            deleted: sql<number>`count(*) FILTER (WHERE NOT ${all.staying})::int`,
            kept: sql<number>`count(*) FILTER (WHERE ${direct} AND ${all.staying})::int`,
          })
          .from(swept)
          .where(all.going);
        if (row && row.deleted > 0) deleted.push({ type: sweep.registration.type.slug as EntitySlug, count: row.deleted });
        kept += row?.kept ?? 0;
      }
      return { removedFrom: (await references.count(db, table, ids)) + (await relations.count(db, type.slug as EntitySlug, ids, going)) + kept, deleted };
    },

    async describe(db, values, resolved) {
      const record: EntityRecord = { id: "", createdAt: "", updatedAt: "", values: { ...values } };
      await attachRelated(db, [record], customOf(resolved ?? (await resolve(db))));
      withDerived(record);
      const own = Object.fromEntries(derived.map(({ key }) => [key, record.values[key]]));
      return { values: { ...values, ...own }, ...(record.related && { related: record.related }) };
    },

    async oneLine(db, record) {
      if (type.subtitleField === undefined) return recordIdentity(type, record).oneLine;
      return recordIdentity(type, { ...record, subtitleText: await subtitles.one(db, type, record.values) }).oneLine;
    },
  };
}
