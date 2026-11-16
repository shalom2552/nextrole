import {
  type ConvertOption,
  type CustomFieldDefinition,
  type CustomFieldDraft,
  type CustomFieldLoss,
  type CustomFieldSettings,
  convertValue,
  type EntitySlug,
  isBuiltInList,
  isNewList,
  type ListChoice,
  type OptionListParts,
  type OptionListRef,
  seedOptionNames,
} from "@jobtracker/shared";
import { and, asc, eq, max, type SQL, sql } from "drizzle-orm";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import { updateChanged } from "../db/update.js";
import { Refusal } from "../errors.js";
import { type EntityRegistration, recordsTable, registrationOf, titleColumn } from "../entities/registration.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { type ApiOptionListPart, optionSource } from "../option-lists/parts.js";
import { customFieldDefinitions as table } from "./table.js";
import { hasValue, isFilled, storedValue, withValue, without } from "./values-sql.js";

type FilledField = CustomFieldDefinition & { filled: number };

type Row = typeof table.$inferSelect;

export class CustomFieldGone extends Refusal {
  constructor() {
    super(404, "This field was deleted. Reload the page.");
  }
}

class OrderStale extends Refusal {
  constructor() {
    super(409, "Fields changed elsewhere. Reload the page.");
  }
}

const plural = (count: number) => (count === 1 ? "1 value" : `${count} values`);

// What a change would clear differs from what the client was shown.
class LossesChanged extends Refusal {
  constructor(lost: number) {
    super(409, `Values changed. This change would now clear ${plural(lost)}. Review and try again.`);
  }
}

// The preview's losses a PATCH carries; titles may change meanwhile, so only record and value count.
export type ExpectedLoss = Pick<CustomFieldLoss, "id" | "value">;

export interface CustomFieldStore {
  list: (db: JournalReader, entityType?: EntitySlug) => Promise<CustomFieldDefinition[]>;
  get: (db: JournalReader, id: string) => Promise<CustomFieldDefinition | undefined>;
  // Holds the row until the transaction ends so changes to one field run one after another.
  lock: (tx: JournalTx, id: string) => Promise<CustomFieldDefinition | undefined>;
  withFilled: (db: JournalReader, definitions: readonly CustomFieldDefinition[]) => Promise<FilledField[]>;
  // `listRef` makes or holds a list field's list; it runs after the type's create lock, in the lock order.
  create: (
    tx: JournalTx,
    entityType: EntitySlug,
    draft: CustomFieldDraft<ListChoice>,
    listRef: (list: ListChoice) => Promise<OptionListRef>,
  ) => Promise<CustomFieldDefinition>;
  update: (tx: JournalTx, next: CustomFieldDefinition) => Promise<CustomFieldDefinition>;
  losses: (
    db: JournalReader,
    current: CustomFieldDefinition,
    next: CustomFieldDefinition<ListChoice>,
    timeZone: string,
  ) => Promise<CustomFieldLoss[]>;
  seedNames: (
    db: JournalReader,
    current: CustomFieldDefinition,
    next: CustomFieldDefinition<ListChoice> & { kind: "list" },
    timeZone: string,
  ) => Promise<string[]>;
  // Throws LossesChanged unless it drops exactly `expected`.
  convert: (
    tx: JournalTx,
    current: CustomFieldDefinition,
    next: CustomFieldDefinition,
    timeZone: string,
    expected: readonly ExpectedLoss[],
  ) => Promise<void>;
  reorder: (tx: JournalTx, entityType: EntitySlug, ids: readonly string[]) => Promise<CustomFieldDefinition[]>;
  remove: (tx: JournalTx, id: string) => Promise<void>;
}

const baseKeys = new Set(["id", "entityType", "label", "position", "showInTable", "kind"]);

function toDefinition(row: Row): CustomFieldDefinition {
  const { id, entityType, label, position, showInTable, kind, settings } = row;
  return { id, entityType, label, position, showInTable, kind, ...settings } as CustomFieldDefinition;
}

function toRow(definition: CustomFieldDefinition<ListChoice>) {
  const settings = Object.fromEntries(Object.entries(definition).filter(([key]) => !baseKeys.has(key)));
  const { entityType, label, position, showInTable, kind } = definition;
  const list = definition.kind === "list" ? definition.list : undefined;
  const userListId = typeof list === "string" && !isBuiltInList(list) ? list : null;
  return { entityType, label, position, showInTable, kind, settings, userListId };
}

// `lock` holds the rows until the transaction ends, so a record write checks against fields nobody deletes meanwhile.
export async function readDefinitions(
  db: JournalReader,
  entityType?: EntitySlug,
  { lock = false }: { lock?: boolean } = {},
): Promise<CustomFieldDefinition[]> {
  const query = db
    .select()
    .from(table)
    .where(entityType ? eq(table.entityType, entityType) : undefined);
  if (!lock) return (await query.orderBy(asc(table.entityType), asc(table.position), asc(table.id))).map(toDefinition);
  // Locked in id order, as every write locks several rows of one table, then put in the fields' order.
  const rows = await query.orderBy(asc(table.id)).for("share");
  return rows.toSorted((a, b) => compareKeys(a.entityType, b.entityType) || a.position - b.position || compareKeys(a.id, b.id)).map(toDefinition);
}

// Key by key: settings read back from jsonb come in a different key order than parsed ones.
function sameSettings(a: CustomFieldDefinition, b: CustomFieldDefinition<ListChoice>): boolean {
  const left = toRow(a).settings;
  const right = toRow(b).settings;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return a.kind === b.kind && [...keys].every((key) => Object.is(left[key], right[key]));
}

const lossKey = (loss: ExpectedLoss) => JSON.stringify([loss.id, loss.value]);

function sameLosses(actual: readonly ExpectedLoss[], expected: readonly ExpectedLoss[]): boolean {
  const want = new Set(expected.map(lossKey));
  return actual.length === want.size && actual.every((loss) => want.has(lossKey(loss)));
}

export function createCustomFieldStore(
  entities: readonly EntityRegistration[],
  lists: OptionListParts<ApiOptionListPart>,
): CustomFieldStore {
  const registration = (entityType: string) => registrationOf(entities, entityType);
  const recordTable = (entityType: string) => recordsTable(registration(entityType));

  async function optionsOf(db: JournalReader, settings: CustomFieldSettings<ListChoice>): Promise<ConvertOption[]> {
    if (settings.kind === "relation") {
      const target = registration(settings.target);
      const records = target.table;
      const title = titleColumn(target);
      return db.select({ id: records.id, name: title }).from(records).orderBy(asc(title), asc(records.id)) as Promise<ConvertOption[]>;
    }
    if (settings.kind !== "list" || isNewList(settings.list)) return [];
    const { table: options, scope } = optionSource(lists, settings.list);
    return db
      .select({ id: options.id, name: options.name })
      .from(options)
      .where(scope)
      .orderBy(asc(options.position), asc(options.name)) as Promise<ConvertOption[]>;
  }

  // The ids a list or relation value may name, as text.
  function knownIds(field: CustomFieldDefinition): SQL | undefined {
    if (field.kind === "relation") {
      const { table: records } = registration(field.target);
      return sql`SELECT ${records.id}::text FROM ${records}`;
    }
    if (field.kind !== "list") return undefined;
    const { table: options, scope } = optionSource(lists, field.list);
    return sql`SELECT ${options.id}::text FROM ${options} WHERE ${scope ?? sql`true`}`;
  }

  async function stored(db: JournalReader, current: CustomFieldDefinition) {
    const owner = registration(current.entityType);
    const records = owner.table;
    const title = titleColumn(owner);
    return (await db
      .select({ id: records.id, title, value: storedValue(current.id) })
      .from(records)
      .where(hasValue(current.id))
      .orderBy(asc(title), asc(records.id))) as { id: string; title: string; value: unknown }[];
  }

  async function seedNames(
    db: JournalReader,
    current: CustomFieldDefinition,
    next: CustomFieldDefinition<ListChoice> & { kind: "list" },
    timeZone: string,
  ) {
    const rows = await stored(db, current);
    return seedOptionNames(
      rows.map((row) => row.value),
      current,
      next.several,
      { from: await optionsOf(db, current), timeZone },
    );
  }

  async function plan(db: JournalReader, current: CustomFieldDefinition, next: CustomFieldDefinition<ListChoice>, timeZone: string) {
    if (sameSettings(current, next)) return [];
    const rows = await stored(db, current);
    const from = await optionsOf(db, current);
    const to =
      next.kind === "list" && isNewList(next.list)
        ? (await seedNames(db, current, next, timeZone)).map((name, index) => ({ id: `new:${index}`, name }))
        : await optionsOf(db, next);
    const context = { from, to, timeZone };
    return rows.map(({ id, title, value }) => ({ id, title, stored: value, ...convertValue(value, current, next, context) }));
  }

  const list = (db: JournalReader, entityType?: EntitySlug) => readDefinitions(db, entityType);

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

    // One query per record type, counting every field of it at once.
    async withFilled(db, definitions) {
      const filled = new Map<string, number>();
      for (const entityType of new Set(definitions.map((definition) => definition.entityType))) {
        const fields = definitions.filter((definition) => definition.entityType === entityType);
        const counts = fields.map(
          (field, index) => sql`count(*) FILTER (WHERE ${isFilled(field.id, knownIds(field))})::int AS ${sql.identifier(`f${index}`)}`,
        );
        const result = await db.execute(sql`SELECT ${sql.join(counts, sql`, `)} FROM ${recordTable(entityType)}`);
        const row = result.rows[0] as Record<string, number>;
        for (const [index, field] of fields.entries()) filled.set(field.id, row[`f${index}`] ?? 0);
      }
      return definitions.map((definition) => ({ ...definition, filled: filled.get(definition.id) ?? 0 }));
    },

    async create(tx, entityType, draft, listRef) {
      // A row lock cannot cover a type with no fields yet, so creates for one type queue on a lock named after it.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`custom_field_definitions:${entityType}`}))`);
      const resolved: CustomFieldDraft = draft.kind === "list" ? { ...draft, list: await listRef(draft.list) } : draft;
      const [last] = await tx.select({ position: max(table.position) }).from(table).where(eq(table.entityType, entityType));
      const position = (last?.position ?? -1) + 1;
      const [row] = await tx
        .insert(table)
        .values(toRow({ ...resolved, id: "", entityType, position }))
        .returning();
      return toDefinition(row as Row);
    },

    async update(tx, next) {
      await updateChanged(tx, table, next.id, toRow(next));
      const found = await get(tx, next.id);
      if (!found) throw new CustomFieldGone();
      return found;
    },

    seedNames,

    async losses(db, current, next, timeZone) {
      return (await plan(db, current, next, timeZone)).flatMap(({ id, title, lost }) => (lost === null ? [] : [{ id, title, value: lost }]));
    },

    async convert(tx, current, next, timeZone, expected) {
      const target = recordTable(current.entityType);
      const planned = await plan(tx, current, next, timeZone);
      const lost = planned.flatMap(({ id, lost }) => (lost === null ? [] : [{ id, value: lost }]));
      if (!sameLosses(lost, expected)) throw new LossesChanged(lost.length);
      // In id order, the order every write locks several records in.
      for (const { id, stored, value } of planned.toSorted((a, b) => compareKeys(a.id, b.id))) {
        if (JSON.stringify(value) === JSON.stringify(stored)) continue;
        await tx.execute(sql`UPDATE ${target} SET custom = ${value === null ? without(current.id) : withValue(current.id, value)} WHERE id = ${id}`);
      }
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
          await tx.update(table).set({ position }).where(and(eq(table.id, id), eq(table.entityType, entityType)));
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
