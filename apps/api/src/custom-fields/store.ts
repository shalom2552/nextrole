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
  seedOptionNames,
} from "@jobtracker/shared";
import { and, asc, eq, max, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import type { EntityRegistration } from "../entities/store.js";
import type { JournalDb, JournalTx } from "../journal/journal.js";
import { type ApiOptionListPart, optionSource } from "../option-lists/parts.js";
import { customFieldDefinitions as table } from "./table.js";

export type FilledField = CustomFieldDefinition & { filled: number };

type Row = typeof table.$inferSelect;

export class CustomFieldGone extends Error {}
export class OrderStale extends Error {}
// What a change would clear differs from what the client was shown.
export class LossesChanged extends Error {
  constructor(readonly lost: number) {
    super("losses changed");
  }
}

// The preview's losses a PATCH carries; titles may change meanwhile, so only record and value count.
export type ExpectedLoss = Pick<CustomFieldLoss, "id" | "value">;

export interface CustomFieldStore {
  list: (db: JournalDb | JournalTx, entityType?: EntitySlug) => Promise<CustomFieldDefinition[]>;
  get: (db: JournalDb | JournalTx, id: string) => Promise<CustomFieldDefinition | undefined>;
  // Holds the row until the transaction ends so changes to one field run one after another.
  lock: (tx: JournalTx, id: string) => Promise<CustomFieldDefinition | undefined>;
  withFilled: (db: JournalDb | JournalTx, definitions: readonly CustomFieldDefinition[]) => Promise<FilledField[]>;
  create: (tx: JournalTx, entityType: EntitySlug, draft: CustomFieldDraft) => Promise<CustomFieldDefinition>;
  update: (tx: JournalTx, next: CustomFieldDefinition) => Promise<CustomFieldDefinition>;
  losses: (
    db: JournalDb | JournalTx,
    current: CustomFieldDefinition,
    next: CustomFieldDefinition<ListChoice>,
    timeZone: string,
  ) => Promise<CustomFieldLoss[]>;
  seedNames: (
    db: JournalDb | JournalTx,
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
  db: JournalDb | JournalTx,
  entityType?: EntitySlug,
  { lock = false }: { lock?: boolean } = {},
): Promise<CustomFieldDefinition[]> {
  const query = db
    .select()
    .from(table)
    .where(entityType ? eq(table.entityType, entityType) : undefined)
    .orderBy(asc(table.entityType), asc(table.position), asc(table.id));
  return (await (lock ? query.for("share") : query)).map(toDefinition);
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
  const registration = (entityType: string) => {
    const found = entities.find((entity) => entity.type.slug === entityType);
    if (!found) throw new Error(`no entity table for ${entityType}`);
    return found;
  };
  const recordTable = (entityType: string) => sql.identifier(getTableConfig(registration(entityType).table).name);

  async function optionsOf(db: JournalDb | JournalTx, settings: CustomFieldSettings<ListChoice>): Promise<ConvertOption[]> {
    if (settings.kind === "relation") {
      const { type, table: records } = registration(settings.target);
      const title = records[type.titleField];
      if (!title) throw new Error(`${type.slug} has no column for its title field`);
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

  async function stored(db: JournalDb | JournalTx, current: CustomFieldDefinition) {
    const { type, table: records } = registration(current.entityType);
    const title = records[type.titleField];
    if (!title) throw new Error(`${type.slug} has no column for its title field`);
    const rows = (await db
      .select({ id: records.id, title, value: sql`${records.custom} -> ${current.id}::text` })
      .from(records)
      .where(sql`${records.custom} ? ${current.id}::text`)
      .orderBy(asc(title), asc(records.id))) as { id: string; title: string; value: unknown }[];
    return rows;
  }

  async function seedNames(
    db: JournalDb | JournalTx,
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

  async function plan(db: JournalDb | JournalTx, current: CustomFieldDefinition, next: CustomFieldDefinition<ListChoice>, timeZone: string) {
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

  const list = (db: JournalDb | JournalTx, entityType?: EntitySlug) => readDefinitions(db, entityType);


  async function get(db: JournalDb | JournalTx, id: string) {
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

    async withFilled(db, definitions) {
      return Promise.all(
        definitions.map(async (definition) => {
          const result = await db.execute(sql`
            SELECT count(*)::int AS filled FROM ${recordTable(definition.entityType)}
            WHERE custom ? ${definition.id}
              AND custom -> ${definition.id} NOT IN ('null'::jsonb, '""'::jsonb, '[]'::jsonb, 'false'::jsonb)`);
          return { ...definition, filled: (result.rows[0] as { filled: number }).filled };
        }),
      );
    },

    async create(tx, entityType, draft) {
      // A row lock cannot cover a type with no fields yet, so creates for one type queue on a lock named after it.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`custom_field_definitions:${entityType}`}))`);
      const [last] = await tx.select({ position: max(table.position) }).from(table).where(eq(table.entityType, entityType));
      const position = (last?.position ?? -1) + 1;
      const [row] = await tx
        .insert(table)
        .values(toRow({ ...draft, id: "", entityType, position }))
        .returning();
      return toDefinition(row as Row);
    },

    async update(tx, next) {
      const [row] = await tx.update(table).set(toRow(next)).where(eq(table.id, next.id)).returning();
      if (!row) throw new CustomFieldGone();
      return toDefinition(row);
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
      // Raw SQL so updatedAt stays: the field changed, not the records.
      for (const { id, stored, value } of planned) {
        if (JSON.stringify(value) === JSON.stringify(stored)) continue;
        const custom =
          value === null ? sql`custom - ${current.id}::text` : sql`jsonb_set(custom, ARRAY[${current.id}::text], ${JSON.stringify(value)}::jsonb)`;
        await tx.execute(sql`UPDATE ${target} SET custom = ${custom} WHERE id = ${id}`);
      }
    },

    async reorder(tx, entityType, ids) {
      const current = await tx.select().from(table).where(eq(table.entityType, entityType)).for("update");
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
      // Raw SQL so updatedAt stays: the records did not change, a field left them.
      await tx.execute(sql`UPDATE ${recordTable(row.entityType)} SET custom = custom - ${id}::text WHERE custom ? ${id}`);
    },
  };
}
