import {
  type ConvertOption,
  type CustomFieldDefinition,
  type CustomFieldDraft,
  type CustomFieldLoss,
  type CustomFieldSettings,
  convertValue,
  copy,
  customFieldSwitches,
  type EntitySlug,
  isBuiltInList,
  isNewList,
  type ListChoice,
  type OptionListParts,
  type OptionListRef,
  seedOptionNames,
  switchesOf,
} from "@nextrole/shared";
import { and, asc, eq, max, ne, type SQL, sql } from "drizzle-orm";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import { updateChanged } from "../db/update.js";
import { Refusal } from "../errors.js";
import { type EntityRegistration, recordsTable, registrationOf, relatedRecords } from "../entities/registration.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { type ApiOptionListPart, holdOptions, optionSource } from "../option-lists/parts.js";
import { customFieldDefinitions as table } from "./table.js";
import { hasValue, isFilled, type KnownIds, storedValue, withValue, without } from "./values-sql.js";

type Row = typeof table.$inferSelect;

interface Stored {
  rows: { id: string; title: string; value: unknown }[];
  from: ConvertOption[];
}

export class CustomFieldGone extends Refusal {
  constructor() {
    super(404, copy.server.fields.goneError);
  }
}

class OrderStale extends Refusal {
  constructor() {
    super(409, copy.server.fields.orderStaleError);
  }
}

class LossesChanged extends Refusal {
  constructor(lost: number) {
    super(409, copy.server.fields.lossesChangedError(lost));
  }
}

class DoneOptionGone extends Refusal {
  constructor() {
    super(400, copy.fields.errors.doneOption, { done: copy.fields.errors.doneOption });
  }
}

export type ExpectedLoss = Pick<CustomFieldLoss, "id" | "value">;

export interface CustomFieldStore {
  list: (db: JournalReader, entityType?: EntitySlug) => Promise<CustomFieldDefinition[]>;
  get: (db: JournalReader, id: string) => Promise<CustomFieldDefinition | undefined>;
  lock: (tx: JournalTx, id: string) => Promise<CustomFieldDefinition | undefined>;
  filled: (db: JournalReader, entityType: EntitySlug) => Promise<Record<string, number>>;
  create: <List extends ListChoice>(tx: JournalTx, entityType: EntitySlug, draft: CustomFieldDraft<List>, listRef: (list: List) => Promise<OptionListRef>) => Promise<CustomFieldDefinition>;
  losses: (db: JournalReader, current: CustomFieldDefinition, next: CustomFieldDefinition<ListChoice>, timeZone: string) => Promise<CustomFieldLoss[]>;
  update: (
    tx: JournalTx,
    current: CustomFieldDefinition,
    next: CustomFieldDefinition<ListChoice>,
    timeZone: string,
    expected: readonly ExpectedLoss[],
    listRef: (list: ListChoice, seed: () => Promise<string[]>) => Promise<OptionListRef>,
  ) => Promise<CustomFieldDefinition>;
  reorder: (tx: JournalTx, entityType: EntitySlug, ids: readonly string[]) => Promise<CustomFieldDefinition[]>;
  remove: (tx: JournalTx, id: string) => Promise<void>;
}

const baseKeys = new Set<string>(["id", "entityType", "label", "position", "kind", ...customFieldSwitches]);

function toDefinition(row: Row): CustomFieldDefinition {
  const { id, entityType, label, position, kind, settings } = row;
  return { id, entityType, label, position, ...switchesOf(row), kind, ...settings } as CustomFieldDefinition;
}

function toRow(definition: CustomFieldDefinition<ListChoice>) {
  const settings = Object.fromEntries(Object.entries(definition).filter(([key]) => !baseKeys.has(key)));
  const { entityType, label, position, kind } = definition;
  const list = definition.kind === "list" ? definition.list : undefined;
  const userListId = typeof list === "string" && !isBuiltInList(list) ? list : null;
  return { entityType, label, position, ...switchesOf(definition), kind, settings, userListId };
}

export async function readDefinitions(db: JournalReader, entityType?: EntitySlug, { lock = false }: { lock?: boolean } = {}): Promise<CustomFieldDefinition[]> {
  const query = db
    .select()
    .from(table)
    .where(entityType ? eq(table.entityType, entityType) : undefined);
  if (!lock) return (await query.orderBy(asc(table.entityType), asc(table.position), asc(table.id))).map(toDefinition);
  const rows = await query.orderBy(asc(table.id)).for("share");
  return rows.toSorted((a, b) => compareKeys(a.entityType, b.entityType) || a.position - b.position || compareKeys(a.id, b.id)).map(toDefinition);
}

function sameSettings(a: CustomFieldDefinition, b: CustomFieldDefinition<ListChoice>): boolean {
  const left = toRow(a).settings;
  const right = toRow(b).settings;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)].filter((key) => key !== "done"));
  return a.kind === b.kind && [...keys].every((key) => Object.is(left[key], right[key]));
}

const lossKey = (loss: ExpectedLoss) => JSON.stringify([loss.id, loss.value]);

function sameLosses(actual: readonly ExpectedLoss[], expected: readonly ExpectedLoss[]): boolean {
  const want = new Set(expected.map(lossKey));
  return actual.length === want.size && actual.every((loss) => want.has(lossKey(loss)));
}

export function createCustomFieldStore(entities: readonly EntityRegistration[], lists: OptionListParts<ApiOptionListPart>): CustomFieldStore {
  const registration = (entityType: string) => registrationOf(entities, entityType);
  const recordTable = (entityType: string) => recordsTable(registration(entityType));

  async function optionsOf(db: JournalReader, settings: CustomFieldSettings<ListChoice>): Promise<ConvertOption[]> {
    if (settings.kind === "relation") {
      return (await relatedRecords(registration(settings.target), db)).map(({ id, oneLine }) => ({ id, name: oneLine }));
    }
    if (settings.kind !== "list" || isNewList(settings.list)) return [];
    const { table: options, scope } = optionSource(lists, settings.list);
    return db.select({ id: options.id, name: options.name }).from(options).where(scope).orderBy(asc(options.position), asc(options.name)) as Promise<ConvertOption[]>;
  }

  function knownIds(field: CustomFieldDefinition): KnownIds | undefined {
    if (field.kind === "relation") {
      const { table: records } = registration(field.target);
      return { records: sql`${records}`, id: sql`${records.id}` };
    }
    if (field.kind !== "list") return undefined;
    const { table: options, scope } = optionSource(lists, field.list);
    return { options: sql`SELECT ${options.id}::text FROM ${options} WHERE ${scope ?? sql`true`}` };
  }

  async function stored(db: JournalReader, current: CustomFieldDefinition): Promise<Stored> {
    const owner = registration(current.entityType);
    const records = owner.table;
    const title = owner.title();
    const rows = (await db
      .select({ id: records.id, title, value: storedValue(current.id) })
      .from(records)
      .where(hasValue(current.id))
      .orderBy(asc(title), asc(records.id))) as Stored["rows"];
    return { rows, from: await optionsOf(db, current) };
  }

  const seedNames = ({ rows, from }: Stored, current: CustomFieldDefinition, several: boolean, timeZone: string) =>
    seedOptionNames(
      rows.map((row) => row.value),
      current,
      several,
      { from, timeZone },
    );

  async function plan(db: JournalReader, read: Stored, current: CustomFieldDefinition, next: CustomFieldDefinition<ListChoice>, timeZone: string) {
    const to = next.kind === "list" && isNewList(next.list) ? seedNames(read, current, next.several, timeZone).map((name, index) => ({ id: `new:${index}`, name })) : await optionsOf(db, next);
    const context = { from: read.from, to, timeZone };
    return read.rows.map(({ id, title, value }) => ({ id, title, stored: value, ...convertValue(value, current, next, context) }));
  }

  const list = (db: JournalReader, entityType?: EntitySlug) => readDefinitions(db, entityType);

  const newDone = (next: CustomFieldSettings<ListChoice>, was?: CustomFieldDefinition) =>
    next.kind === "list" && next.done !== undefined && !(was?.kind === "list" && was.done === next.done) ? next.done : undefined;

  async function unlinkOthers(tx: JournalTx, entityType: EntitySlug, ownId?: string) {
    const others = and(eq(table.entityType, entityType), ownId === undefined ? undefined : ne(table.id, ownId), sql`${table.settings} ? 'done'`) as SQL;
    await tx
      .update(table)
      .set({ settings: sql`${table.settings} - 'done'`, updatedAt: sql`now()` })
      .where(inIdOrder(table, others));
  }

  async function holdDone(tx: JournalTx, list: OptionListRef, done: string) {
    if (!(await holdOptions(tx, lists, list, [done]))) throw new DoneOptionGone();
  }

  async function get(db: JournalReader, id: string) {
    const [row] = await db.select().from(table).where(eq(table.id, id));
    return row && toDefinition(row);
  }

  return {
    list,
    get,

    async lock(tx, id) {
      const [row] = await tx.select().from(table).where(eq(table.id, id)).for("update");
      return row && toDefinition(row);
    },

    async filled(db, entityType) {
      const fields = await list(db, entityType);
      if (fields.length === 0) return {};
      const owner = sql`${sql.identifier("owner")}`;
      const counts = fields.map((field, index) => sql`count(*) FILTER (WHERE ${isFilled(owner, field.id, knownIds(field))})::int AS ${sql.identifier(`f${index}`)}`);
      const result = await db.execute(sql`SELECT ${sql.join(counts, sql`, `)} FROM ${recordTable(entityType)} AS ${owner}`);
      const row = result.rows[0] as Record<string, number>;
      return Object.fromEntries(fields.map((field, index) => [field.id, row[`f${index}`] ?? 0]));
    },

    async create(tx, entityType, draft, listRef) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`custom_field_definitions:${entityType}`}))`);
      const done = newDone(draft);
      if (done !== undefined) await unlinkOthers(tx, entityType);
      const resolved: CustomFieldDraft = draft.kind === "list" ? { ...draft, list: await listRef(draft.list) } : draft;
      if (done !== undefined && resolved.kind === "list") await holdDone(tx, resolved.list, done);
      const [last] = await tx
        .select({ position: max(table.position) })
        .from(table)
        .where(eq(table.entityType, entityType));
      const position = (last?.position ?? -1) + 1;
      const [row] = await tx
        .insert(table)
        .values(toRow({ ...resolved, id: "", entityType, position }))
        .returning();
      return toDefinition(row as Row);
    },

    async losses(db, current, next, timeZone) {
      if (sameSettings(current, next)) return [];
      return (await plan(db, await stored(db, current), current, next, timeZone)).flatMap(({ id, title, lost }) => (lost === null ? [] : [{ id, title, value: lost }]));
    },

    async update(tx, current, value, timeZone, expected, listRef) {
      const done = newDone(value, current);
      if (done !== undefined) await unlinkOthers(tx, current.entityType, current.id);
      const converts = !sameSettings(current, value);
      const read = converts ? await stored(tx, current) : { rows: [], from: [] };
      const next: CustomFieldDefinition = value.kind === "list" ? { ...value, list: await listRef(value.list, async () => seedNames(read, current, value.several, timeZone)) } : value;
      if (done !== undefined && next.kind === "list") await holdDone(tx, next.list, done);
      await updateChanged(tx, table, next.id, toRow(next));
      const updated = await get(tx, next.id);
      if (!updated) throw new CustomFieldGone();
      const planned = converts ? await plan(tx, read, current, next, timeZone) : [];
      const lost = planned.flatMap(({ id, lost }) => (lost === null ? [] : [{ id, value: lost }]));
      if (!sameLosses(lost, expected)) throw new LossesChanged(lost.length);
      const changed = planned.filter(({ stored, value }) => JSON.stringify(value) !== JSON.stringify(stored));
      if (changed.length === 0) return updated;
      const target = recordTable(current.entityType);
      const want = JSON.stringify(Object.fromEntries(changed.map(({ id, value }) => [id, value])));
      await tx.execute(
        sql`UPDATE ${target} SET custom = CASE WHEN want.next = 'null'::jsonb THEN ${without(current.id)} ELSE ${withValue(current.id, sql`want.next`)} END
            FROM jsonb_each(${want}::jsonb) AS want(record, next)
            WHERE ${target}.id = want.record::uuid AND ${inIdOrder(target, sql`id IN (SELECT jsonb_object_keys(${want}::jsonb)::uuid)`)}`,
      );
      return updated;
    },

    async reorder(tx, entityType, ids) {
      const current = await tx.select().from(table).where(eq(table.entityType, entityType)).orderBy(asc(table.id)).for("update");
      const known = new Set(current.map((row) => row.id));
      if (ids.length !== known.size || ids.some((id) => !known.has(id)) || new Set(ids).size !== ids.length) {
        throw new OrderStale();
      }
      const positions = new Map(current.map((row) => [row.id, row.position]));
      for (const [position, id] of ids.entries()) {
        if (positions.get(id) !== position) {
          await tx
            .update(table)
            .set({ position })
            .where(and(eq(table.id, id), eq(table.entityType, entityType)));
        }
      }
      return list(tx, entityType);
    },

    async remove(tx, id) {
      const [row] = await tx.delete(table).where(eq(table.id, id)).returning();
      if (!row) throw new CustomFieldGone();
      const records = recordTable(row.entityType);
      await tx.execute(sql`UPDATE ${records} SET custom = ${without(id)} WHERE ${inIdOrder(records, hasValue(id))}`);
    },
  };
}
