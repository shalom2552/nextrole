import type {
  DoneSync,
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
  Settings,
} from "@nextrole/shared";
import {
  copy,
  emptyFieldValue,
  endBeforeStartErrors,
  hasStartingValue,
  idsOf,
  initialListOf,
  isEmptyValue,
  isUuid,
  leavesNoneOf,
  linkRuleErrors,
  mentionTargets,
  parseFieldValue,
  readRecordLinks,
  recordIdentity,
  relatedRecord,
  resolveEntityType,
  type RichTextDoc,
  startingValue,
  titleFieldOf,
} from "@nextrole/shared";
import { and, asc, count, desc, eq, inArray, isNotNull, type SQL, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readDefinitions } from "../custom-fields/store.js";
import { emptiedWhere, merged } from "../custom-fields/values-sql.js";
import { anyOf, type References } from "../db/references.js";
import { inBatches, rowParameters } from "../db/batches.js";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import { updateChangedMany, updateChangedRows } from "../db/update.js";
import { Refusal, refusingViolations, type Violations } from "../errors.js";
import type { JournalDb, JournalReader, JournalTx } from "../journal/journal.js";
import { currentMentions } from "../mentions/labels.js";
import { mentions } from "../mentions/table.js";
import { builtInOptions, type ListsContext, optionSource, startingOption } from "../option-lists/parts.js";
import { hasColumn, kindPart, type Row } from "./kinds.js";
import { holdPickedOptions, type LinkSide, writeLinkRows } from "./option-links.js";
import type { HeldTargets, Relations } from "./relations.js";
import type { ComputedRead, Dependent, EntityRegistration, SharedRead } from "./registration.js";
import { createSubtitles } from "./subtitles.js";
import { type GoingTargets, type Sweep, sweepConditions } from "./sweeps.js";
import { live, type OptionLinkTable, seriesIndexName } from "./table.js";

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
  list: (db: JournalReader, archived?: boolean) => Promise<EntityRecord[]>;
  get: (db: JournalReader, id: string, type?: ResolvedEntityType) => Promise<EntityRecord | undefined>;
  getMany: (db: JournalReader, ids: readonly string[], customFields?: readonly ResolvedField[]) => Promise<EntityRecord[]>;
  listWhere: (db: JournalReader, where: SQL) => Promise<EntityRecord[]>;
  related: (db: JournalReader, ids: readonly string[]) => Promise<Map<string, RelatedRecord>>;
  create: (tx: JournalTx, values: EntityValues, timeZone?: string) => Promise<EntityRecord>;
  update: (tx: JournalTx, id: string, values: EntityValues, timeZone?: string) => Promise<EntityRecord>;
  updateMany: (tx: JournalTx, ids: readonly string[], values: EntityValues, timeZone?: string) => Promise<EntityRecord[]>;
  remove: (tx: JournalTx, ids: readonly string[]) => Promise<string[]>;
  archive: (tx: JournalTx, ids: readonly string[], archived: boolean) => Promise<EntityRecord[]>;
  references: (db: JournalDb, ids: readonly string[]) => Promise<EntityReferences>;
  describe: (db: JournalReader, values: EntityValues, type?: ResolvedEntityType) => Promise<Pick<EntityRecord, "values" | "related">>;
  oneLine: (db: JournalReader, record: Pick<EntityRecord, "values" | "related">) => Promise<string>;
}

interface CustomValues {
  set: Row;
  cleared: string[];
  targets: HeldTargets[];
  fields: readonly ResolvedField[];
}

export type AfterWrite = (tx: JournalTx, records: readonly EntityRecord[], values: EntityValues, mode: EntityWriteMode) => Promise<void>;

export type BeforeWrite = (
  tx: JournalTx,
  ids: readonly string[],
  values: EntityValues,
  rows?: ReadonlyMap<string, EntityValues>,
) => Promise<((records: readonly EntityRecord[]) => Promise<void>) | undefined>;

export interface Rolled {
  values: EntityValues;
  rows: ReadonlyMap<string, EntityValues>;
}

export type SyncedDone = DoneSync & { roll?: (tx: JournalTx, ids: readonly string[]) => Promise<Rolled | null> };

export interface WriteContext {
  resolved: () => Promise<ResolvedEntityType>;
  timeZone?: string;
}

export type SyncDone = (tx: JournalTx, values: EntityValues, mode: EntityWriteMode, context: WriteContext) => Promise<SyncedDone | null>;

interface StoreContext extends ListsContext {
  references: References;
  relations: Relations;
  dependents: readonly Dependent[];
  sweeps: readonly Sweep[];
  now: () => Date;
  settings: (db: JournalReader) => Promise<Settings>;
  afterWrite?: AfterWrite;
  beforeWrite?: BeforeWrite;
  syncDone?: SyncDone;
}

interface SideTable extends LinkSide {
  field: FieldDefinition;
  options?: ReturnType<typeof builtInOptions>;
}

export function createEntityStore(registration: EntityRegistration, { lists, references, relations, dependents, sweeps, now, settings, afterWrite, beforeWrite, syncDone }: StoreContext): EntityStore {
  const { type, table, optionLinks } = registration;
  const columnFields = type.fields.filter(hasColumn);
  const linkFields = type.fields.filter((field): field is FieldOfKind<"multiOption"> => field.kind === "multiOption");
  const richTextFields = type.fields.filter((field) => field.kind === "richText");
  const relationFields = type.fields.filter((field): field is FieldOfKind<"relation"> => field.kind === "relation");
  const severalRelations = relationFields.filter((field) => field.several);
  const recordLinkFields = type.fields.filter((field) => field.kind === "recordLinks");
  const builtInKeys = new Set(type.fields.map((field) => field.key));
  const derived = Object.entries(type.derived ?? {}).flatMap(([key, derive]) => (derive ? [{ key, derive }] : []));
  const computedTitle = titleFieldOf(type)?.computed === true;
  const timeKeys = type.fields.filter((field) => field.role === "start" || field.role === "end").map((field) => field.key);
  const violations: Violations = type.series ? { [seriesIndexName(getTableConfig(table).name, type.series)]: new Refusal(409, copy.server.records.seriesDayTaken(type.labels)) } : {};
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
      return { field, link, other: link.optionId, otherKey: "optionId" as const, options: builtInOptions(lists, field.list) };
    }),
    ...severalRelations.map((field) => {
      const link = registration.relationLink(field.key);
      return { field, link, other: link.targetId, otherKey: "targetId" as const };
    }),
  ];

  async function readLinks(db: JournalReader, ids: readonly string[]): Promise<Map<string, Row>> {
    const byRecord = new Map<string, Row>(ids.map((id) => [id, {}]));
    if (ids.length === 0) return byRecord;
    for (const { field, link, other, options } of sideTables) {
      const rows = await inBatches(ids, 1, (batch) => {
        const query = db.select({ recordId: link.recordId, otherId: other }).from(link);
        const linked = inArray(link.recordId, batch);
        if (!options) return query.where(linked);
        return query.innerJoin(options, eq(other, options.id)).where(linked).orderBy(asc(options.position), asc(options.name));
      });
      for (const id of ids) (byRecord.get(id) as Row)[field.key] = [];
      for (const row of rows) ((byRecord.get(row.recordId as string) as Row)[field.key] as string[]).push(row.otherId as string);
    }
    if (recordLinkFields.length === 0) return byRecord;
    const held = await relations.links.read(db, ids);
    for (const id of ids) for (const field of recordLinkFields) (byRecord.get(id) as Row)[field.key] = held.get(id)?.[field.key] ?? [];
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
      archivedAt: row.archivedAt instanceof Date ? row.archivedAt.toISOString() : null,
      values: {
        ...Object.fromEntries(type.fields.map((field) => [field.key, kindPart(field).read(field, merged)])),
        ...Object.fromEntries(custom.map((field) => [field.key, stored[field.key] ?? emptyFieldValue(field)])),
      },
    };
  }

  async function readComputed(db: JournalReader, records: EntityRecord[]) {
    if (records.length === 0) return;
    const at = now();
    const ids = records.map((record) => record.id);
    const loaded = new Map<SharedRead<unknown>, Promise<unknown>>();
    let settingsRead: Promise<Settings> | undefined;
    const context: ComputedRead = {
      records,
      now: at,
      settings: () => {
        settingsRead ??= settings(db);
        return settingsRead;
      },
      shared<T>(load: SharedRead<T>) {
        const found = loaded.get(load) ?? load(db, ids, at);
        loaded.set(load, found);
        return found as Promise<T>;
      },
    };
    for (const { field, read } of readers) {
      const found = await read(context);
      for (const record of records) record.values[field.key] = kindPart(field).read(field, { [field.key]: found.get(record.id) });
    }
  }

  async function toRecords(db: JournalReader, rows: Row[], fields?: readonly ResolvedField[], computed = true): Promise<EntityRecord[]> {
    const custom = fields ?? customOf(await resolve(db));
    const links = await readLinks(
      db,
      rows.map((row) => row.id as string),
    );
    const records = rows.map((row) => toRecord(row, links.get(row.id as string) ?? {}, custom));
    if (computed) await readComputed(db, records);
    await readCustomOptions(db, records, custom);
    await attachRelated(db, records, custom);
    await labelMentions(db, records);
    return records.map(withDerived);
  }

  async function labelMentions(db: JournalReader, records: EntityRecord[]) {
    const docs = records.flatMap((record) => richTextFields.flatMap((field) => (record.values[field.key] as RichTextDoc | null) ?? []));
    if (docs.length === 0) return;
    const current = await currentMentions(db, relations, docs);
    for (const record of records) {
      for (const field of richTextFields) {
        const doc = record.values[field.key] as RichTextDoc | null;
        if (doc) record.values[field.key] = current(doc);
      }
    }
  }

  async function attachRelated(db: JournalReader, records: EntityRecord[], custom: readonly ResolvedField[]) {
    const fields = [...relationFields, ...custom.filter((field): field is ResolvedField & FieldOfKind<"relation"> => field.kind === "relation")];
    if (fields.length === 0 && recordLinkFields.length === 0) return;
    const wanted = new Map<string, Set<string>>();
    const want = (target: string, ids: readonly string[]) => wanted.set(target, new Set([...(wanted.get(target) ?? []), ...ids]));
    for (const record of records) {
      for (const field of fields) want(field.target, idsOf(record.values[field.key]));
      for (const field of recordLinkFields) for (const link of readRecordLinks(record.values[field.key])) want(link.type, [link.id]);
    }
    const named = new Map<string, RelatedRecord>();
    for (const [target, ids] of wanted) for (const [id, found] of await relations.related(db, target as EntitySlug, [...ids])) named.set(id, found);
    const rank = new Map([...named.keys()].map((id, index) => [id, index]));
    const byName = (a: string, b: string) => (rank.get(a) as number) - (rank.get(b) as number);
    for (const record of records) {
      const related: Record<string, RelatedRecord> = {};
      for (const field of fields) {
        const known = idsOf(record.values[field.key]).filter((id) => named.has(id));
        for (const id of known) related[id] = named.get(id) as RelatedRecord;
        record.values[field.key] = !field.several ? (known[0] ?? null) : severalRelations.includes(field) ? known.toSorted(byName) : known;
      }
      for (const field of recordLinkFields) {
        const known = readRecordLinks(record.values[field.key]).filter((link) => named.has(link.id));
        for (const link of known) related[link.id] = named.get(link.id) as RelatedRecord;
        record.values[field.key] = known;
      }
      if (Object.keys(related).length > 0) record.related = related;
    }
  }

  async function readCustomOptions(db: JournalReader, records: EntityRecord[], custom: readonly ResolvedField[]) {
    for (const field of custom) {
      if (field.kind !== "singleOption" && field.kind !== "multiOption") continue;
      const several = field.kind === "multiOption";
      const picked = (record: EntityRecord) => idsOf(record.values[field.key]);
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

  async function customValues(values: EntityValues, resolved: () => Promise<ResolvedEntityType>): Promise<CustomValues | null> {
    const named = Object.keys(values).filter((key) => !builtInKeys.has(key));
    if (named.length === 0) return null;
    const fields = customOf(await resolved());
    const set: Row = {};
    const cleared: string[] = [];
    const targets: HeldTargets[] = [];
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
        targets.push({ target: field.target as EntitySlug, ids: idsOf(parsed.value) });
      }
    }
    return { set, cleared, targets, fields };
  }

  async function holdBeforeRow(tx: JournalTx, values: EntityValues, resolved: () => Promise<ResolvedEntityType>): Promise<CustomValues | null> {
    const custom = await customValues(values, resolved);
    const pickedCustom = custom?.fields.filter((field) => Object.hasOwn(custom.set, field.key)) ?? [];
    if (!(await holdPickedOptions(tx, lists, [...type.fields, ...pickedCustom], { ...values, ...custom?.set }))) throw new OptionGone();
    const builtIn = relationFields.flatMap((field) => {
      if (!Object.hasOwn(values, field.key)) return [];
      const ids = idsOf(values[field.key]);
      return ids.length > 0 ? [{ target: field.target as EntitySlug, ids }] : [];
    });
    const linked = recordLinkFields.flatMap((field) => (Object.hasOwn(values, field.key) ? readRecordLinks(values[field.key]).map((link) => ({ target: link.type, ids: [link.id] })) : []));
    if (!(await relations.hold(tx, [...builtIn, ...linked, ...(custom?.targets ?? [])]))) throw new RelationGone();
    return custom;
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
    return Object.assign({}, ...columnFields.filter((field) => Object.hasOwn(values, field.key)).map((field) => kindPart(field).write(field, values[field.key])));
  }

  async function writeLinks(tx: JournalTx, ids: readonly string[], values: EntityValues): Promise<Set<string>> {
    const changed = new Set<string>();
    for (const side of sideTables) {
      if (!Object.hasOwn(values, side.field.key)) continue;
      for (const recordId of await writeLinkRows(tx, side, ids, idsOf(values[side.field.key]))) changed.add(recordId);
    }
    for (const field of recordLinkFields) {
      if (!Object.hasOwn(values, field.key)) continue;
      const links = readRecordLinks(values[field.key]);
      if (links.some((link) => ids.includes(link.id))) throw new Refusal(400, copy.server.links.selfLinkError(type.labels), { [field.key]: copy.server.links.selfLinkError(type.labels) });
      for (const recordId of await relations.links.write(tx, type.slug, ids, field.key, links)) changed.add(recordId);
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

  async function writtenRecords(db: JournalReader, ids: readonly string[], fields?: readonly ResolvedField[]): Promise<EntityRecord[]> {
    const rows = (await inBatches(ids, 1, (batch) => db.select().from(table).where(inArray(table.id, batch)))) as Row[];
    const byId = new Map((await toRecords(db, rows, fields, false)).map((record) => [record.id, record]));
    return ids.map((id) => {
      const record = byId.get(id);
      if (!record) throw new Error(`${type.slug} ${id} vanished during a write`);
      return record;
    });
  }

  function resolvedOnce(tx: JournalTx): () => Promise<ResolvedEntityType> {
    let resolving: Promise<ResolvedEntityType> | undefined;
    return () => {
      resolving ??= resolve(tx, true);
      return resolving;
    };
  }

  function customWrite(custom: CustomValues | null, emptied: DoneSync["emptied"]): SQL | undefined {
    const next = custom ? merged(custom.set, custom.cleared) : undefined;
    if (!emptied) return next;
    return emptiedWhere(emptied.key, emptied.option, next ?? sql`custom`);
  }

  const writeRows = (tx: JournalTx, ids: readonly string[], values: EntityValues, custom: SQL | undefined) =>
    refusingViolations(violations, () => updateChangedMany(tx, table, ids, { ...columnValues(values), ...(custom && { custom }) }));

  async function writeRolled(tx: JournalTx, { values, rows }: Rolled, resolved: () => Promise<ResolvedEntityType>): Promise<string[]> {
    const ids = [...rows.keys()];
    const custom = await customValues(values, resolved);
    const common = await writeRows(tx, ids, values, customWrite(custom, undefined));
    const own = await updateChangedRows(
      tx,
      table,
      ids.map((id) => ({ id, values: columnValues(rows.get(id) ?? {}) })),
    );
    return [...common, ...own];
  }

  async function updateMany(tx: JournalTx, ids: readonly string[], given: EntityValues, timeZone?: string): Promise<EntityRecord[]> {
    const resolved = resolvedOnce(tx);
    const sync = (await syncDone?.(tx, given, "update", { resolved, timeZone })) ?? null;
    const values = sync?.values ?? given;
    const custom = await holdBeforeRow(tx, values, resolved);
    const sorted = [...new Set(ids)].toSorted(compareKeys);
    const rolled = (await sync?.roll?.(tx, sorted)) ?? null;
    const rows = rolled && new Map([...rolled.rows].map(([id, own]) => [id, { ...rolled.values, ...own }]));
    const follow = await beforeWrite?.(tx, sorted, values, rows ?? undefined);
    const plain = rolled ? sorted.filter((id) => !rolled.rows.has(id)) : sorted;
    const written = new Set([...(await writeRows(tx, plain, values, customWrite(custom, sync?.emptied))), ...(rolled ? await writeRolled(tx, rolled, resolved) : [])]);
    const unwritten = sorted.filter((id) => !written.has(id));
    const unchanged = new Set(
      (await inBatches(unwritten, 1, (batch) => tx.select({ id: table.id }).from(table).where(inArray(table.id, batch)).orderBy(asc(table.id)).for("no key update"))).map((row) => row.id as string),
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
    const records = await writtenRecords(tx, held, custom?.fields);
    refuseUnlinked(records, values);
    refuseBackwards(records, values);
    await writeMentions(tx, records, values);
    await afterWrite?.(tx, records, values, "update");
    await follow?.(records);
    await readComputed(tx, records);
    return records;
  }

  async function insert(tx: JournalTx, given: EntityValues, timeZone?: string): Promise<EntityRecord> {
    const resolved = resolvedOnce(tx);
    const values = await withInitial(tx, (await syncDone?.(tx, given, "create", { resolved, timeZone }))?.values ?? given);
    const custom = await holdBeforeRow(tx, values, resolved);
    const follow = await beforeWrite?.(tx, [], values);
    const written = { ...columnValues(values), ...(custom && { custom: custom.set }) };
    const [row] = (await refusingViolations(violations, () =>
      tx
        .insert(table)
        .values(written as never)
        .returning(),
    )) as Row[];
    const id = (row as Row).id as string;
    await writeLinks(tx, [id], values);
    const records = await writtenRecords(tx, [id], custom?.fields);
    refuseBackwards(records, values);
    await writeMentions(tx, records, values);
    await afterWrite?.(tx, records, values, "create");
    await follow?.(records);
    await readComputed(tx, records);
    return records[0] as EntityRecord;
  }

  function refuseBackwards(records: readonly EntityRecord[], values: EntityValues) {
    if (!timeKeys.some((key) => Object.hasOwn(values, key))) return;
    for (const record of records) {
      const errors = endBeforeStartErrors(type, record.values);
      const [message] = Object.values(errors);
      if (message) throw new Refusal(400, message, errors);
    }
  }

  function refuseUnlinked(records: readonly EntityRecord[], values: EntityValues) {
    const rule = type.atLeastOne;
    const unlinked = records.find((record) => leavesNoneOf(type, record.values));
    if (rule && unlinked) throw new Refusal(400, rule.message, linkRuleErrors(type, unlinked.values, values));
  }

  return {
    type,

    resolve: (db) => resolve(db),

    async list(db, archived = false) {
      const rows = (await db
        .select()
        .from(table)
        .where(archived ? isNotNull(table.archivedAt) : live(table))
        .orderBy(...listOrder())) as Row[];
      return toRecords(db, rows);
    },

    async listWhere(db, where) {
      const rows = (await db
        .select()
        .from(table)
        .where(where)
        .orderBy(...listOrder())) as Row[];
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
      const rows = (await inBatches(ids, 1, (batch) => db.select().from(table).where(inArray(table.id, batch)))) as Row[];
      return toRecords(db, rows, customFields);
    },

    create: (tx, given, timeZone) => insert(tx, given, timeZone),

    async update(tx, id, values, timeZone) {
      const [record] = await updateMany(tx, [id], values, timeZone);
      if (!record) throw new RecordGone(noSuchRecord(type));
      return record;
    },

    updateMany,

    async remove(tx, ids) {
      if (ids.length === 0) return [];
      const pointingAt = await relations.pointingAt(tx, [type.slug, ...dependents.map((dependent) => dependent.registration.type.slug)] as EntitySlug[]);
      const pointing = pointingAt.get(type.slug as EntitySlug) ?? [];
      const dependentPointing = dependents.map((dependent) => pointingAt.get(dependent.registration.type.slug as EntitySlug) ?? []);
      if ([pointing, ...dependentPointing].some((fields) => fields.length > 0)) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('relation_strip'))`);
      }
      const held = (
        await tx
          .select({ id: table.id })
          .from(table)
          .where(inArray(table.id, [...ids]))
          .orderBy(asc(table.id))
          .for("update")
      ).map((row) => row.id as string);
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
      const linked: { table: EntityRegistration["table"]; linkedNowhere: SQL; ids: string[] }[] = [];
      for (const sweep of sweeps) {
        const { table: records } = sweep.registration;
        const { linkedToGoing, linkedNowhere } = sweepConditions(sweep, goingTargets);
        const rows = await tx.select({ id: records.id }).from(records).where(linkedToGoing).orderBy(asc(records.id)).for("update");
        linked.push({ table: records, linkedNowhere, ids: rows.map((row) => row.id as string) });
      }
      await tx.delete(table).where(inArray(table.id, held));
      const swept: string[][] = [];
      for (const { table: records, linkedNowhere, ids: candidates } of linked) {
        const rows = await inBatches(candidates, 1, (batch) =>
          tx
            .delete(records)
            .where(and(inArray(records.id, batch), linkedNowhere))
            .returning({ id: records.id }),
        );
        swept.push(rows.map((row) => row.id as string));
      }
      const gone = [...held, ...going.flat(), ...swept.flat()];
      await tx.delete(mentions).where(inIdOrder(mentions, inArray(mentions.fromId, gone), "update"));
      await relations.links.drop(tx, gone);
      await relations.strip(tx, pointing, held);
      for (const [index, fields] of dependentPointing.entries()) await relations.strip(tx, fields, going[index] ?? []);
      return held;
    },

    async archive(tx, ids, archived) {
      const unchanged = archived ? live(table) : isNotNull(table.archivedAt);
      const changed = await inBatches([...new Set(ids)].toSorted(compareKeys), 1, (batch) =>
        tx
          .update(table)
          .set({ archivedAt: archived ? now() : null, updatedAt: sql`now()` } as never)
          .where(inIdOrder(table, and(inArray(table.id, batch), unchanged) as SQL))
          .returning({ id: table.id }),
      );
      const records = await writtenRecords(
        tx,
        changed.map((row) => row.id as string),
      );
      await readComputed(tx, records);
      return records;
    },

    async references(db, ids) {
      const deleted: EntityReferences["deleted"] = [];
      for (const { registration: dependent, column } of dependents) {
        const [row] = await db
          .select({ count: count() })
          .from(dependent.table)
          .where(inArray(column, [...ids]));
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
        const direct = sweepConditions(sweep, (target) => (target === type.slug ? own : null)).linkedToGoing;
        const swept = sweep.registration.table;
        const [row] = await db
          .select({
            deleted: sql<number>`count(*) FILTER (WHERE NOT ${all.linkedElsewhere})::int`,
            kept: sql<number>`count(*) FILTER (WHERE ${direct} AND ${all.linkedElsewhere})::int`,
          })
          .from(swept)
          .where(all.linkedToGoing);
        if (row && row.deleted > 0) deleted.push({ type: sweep.registration.type.slug as EntitySlug, count: row.deleted });
        kept += row?.kept ?? 0;
      }
      return { removedFrom: (await references.count(db, table, ids)) + (await relations.count(db, type.slug as EntitySlug, ids, going)) + kept, deleted };
    },

    async describe(db, values, resolved) {
      const record: EntityRecord = { id: "", createdAt: "", updatedAt: "", archivedAt: null, values: { ...values } };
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
