import {
  copy,
  extrasDefaults,
  isInUse,
  newColorHex,
  nextColor,
  type Option,
  type OptionCreate,
  type OptionDraft,
  type OptionListDefinition,
  type OptionListSave,
  type OptionUsers,
} from "@nextrole/shared";
import { and, asc, eq, getTableName, inArray, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { readDefinitions } from "../custom-fields/store.js";
import { holds, replaced, stripped } from "../custom-fields/values-sql.js";
import { type EntityRegistration, recordsTable } from "../entities/registration.js";
import type { JournalDb, JournalReader, JournalTx } from "../journal/journal.js";
import { inIdOrder } from "../db/lock-order.js";
import type { References } from "../db/references.js";
import { Refusal } from "../errors.js";
import { optionNameUnique, optionOf } from "./table.js";

export type OptionTable = PgTable & { id: PgColumn; name: PgColumn; position: PgColumn; color: PgColumn };

export interface OptionListRegistration {
  definition: OptionListDefinition;
  table: OptionTable;
  scope?: ListScope;
}

interface ListScope {
  column: PgColumn;
  id: string;
  values: Record<string, unknown>;
  hold: (tx: JournalTx) => Promise<boolean>;
}

export const listGone = copy.server.optionLists.listGoneError;
const paletteEmpty = copy.server.optionLists.paletteEmptyError;

export interface OptionListStore {
  definition: OptionListDefinition;
  nameUnique: string;
  list: (db: JournalDb) => Promise<Option[]>;
  add: (tx: JournalTx, input: string | OptionCreate) => Promise<Option>;
  save: (tx: JournalTx, save: OptionListSave) => Promise<Option[]>;
  seed: (tx: JournalTx, names: readonly string[]) => Promise<Option[]>;
  usages: (db: JournalDb, optionId: string) => Promise<OptionUsers>;
  clearable: () => boolean;
}

export interface StoreContext {
  palette: OptionTable;
  references: References;
  entities: readonly EntityRegistration[];
  linkTables: readonly PgTable[];
  profileTables: readonly PgTable[];
}

type Row = Record<string, unknown> & { id: string; name: string; position: number; color: string };
type Values = Record<string, unknown>;

export async function optionRows(db: JournalReader, table: OptionTable, where: SQL | undefined): Promise<Row[]> {
  return (await db.select().from(table).where(where).orderBy(asc(table.position), asc(table.name))) as Row[];
}

export function createOptionListStore({ definition, table, scope }: OptionListRegistration, { palette, references, entities, linkTables, profileTables }: StoreContext): OptionListStore {
  const inList = scope ? eq(scope.column, scope.id) : undefined;

  const toOption = (row: Row): Option => optionOf(definition, row);

  function values(draft: OptionDraft, position: number): Values {
    return { name: draft.name, position, color: draft.color, ...draft.extras };
  }

  async function hold(tx: JournalTx) {
    if (scope && !(await scope.hold(tx))) throw new Refusal(404, listGone);
  }

  function insert(tx: JournalTx, rows: Values[]) {
    return tx
      .insert(table)
      .values(rows.map((row) => ({ ...row, ...scope?.values })) as never)
      .returning();
  }

  function update(tx: JournalTx, id: string, next: Values) {
    return tx
      .update(table)
      .set(next as never)
      .where(and(eq(table.id, id), inList));
  }

  function isUnchanged(row: Row, next: Values): boolean {
    return Object.entries(next).every(([key, value]) => Object.is(row[key], value));
  }

  const rows = (db: JournalReader) => optionRows(db, table, inList);

  async function paletteIds(tx: JournalTx): Promise<string[]> {
    await tx.select({ id: palette.id }).from(palette).orderBy(asc(palette.id)).for("key share");
    const colors = await tx.select({ id: palette.id }).from(palette).orderBy(asc(palette.position), asc(palette.name));
    return colors.map((row) => row.id as string);
  }

  async function append(tx: JournalTx, names: readonly string[]): Promise<Option[]> {
    await hold(tx);
    if (names.length === 0) return [];
    const existing = (await tx.select({ position: table.position, color: table.color }).from(table).where(inList)) as { position: number; color: string }[];
    const start = existing.reduce((last, row) => Math.max(last, row.position), -1) + 1;
    const colors = definition.color === "own" ? [] : await paletteIds(tx);
    const used = existing.map((row) => row.color);
    const added = names.map((name, index) => {
      const color = definition.color === "own" ? newColorHex : nextColor(colors, used);
      if (!color) throw new Refusal(409, paletteEmpty);
      used.push(color);
      return values({ name, color, extras: extrasDefaults(definition) }, start + index);
    });
    return ((await insert(tx, added)) as Row[]).map(toOption);
  }

  async function checkColors(tx: JournalTx, options: readonly OptionDraft[]) {
    if (definition.color === "own") return;
    const known = new Set(await paletteIds(tx));
    if (options.some((option) => !known.has(option.color))) {
      throw new Refusal(409, copy.server.optionLists.colorGoneError);
    }
  }

  async function customFields(db: JournalReader) {
    const found = (await readDefinitions(db)).flatMap((field) => (field.kind === "list" && field.list === definition.slug ? [field] : []));
    return found.flatMap((field) => {
      const entity = entities.find((candidate) => candidate.type.slug === field.entityType);
      return entity ? [{ field, table: recordsTable(entity) }] : [];
    });
  }

  async function countCustom(db: JournalReader, optionId: string): Promise<number> {
    let total = 0;
    for (const { field, table: records } of await customFields(db)) {
      const result = await db.execute<{ count: number }>(sql`SELECT count(*)::int AS count FROM ${records} WHERE ${holds(field.id, [optionId])}`);
      total += result.rows[0]?.count ?? 0;
    }
    return total;
  }

  async function moveCustom(tx: JournalTx, from: string, to: string) {
    for (const { field, table: records } of await customFields(tx)) {
      await tx.execute(sql`UPDATE ${records} SET custom = ${replaced(field.id, from, to)} WHERE ${inIdOrder(records, holds(field.id, [from]))}`);
    }
  }

  const links = new Set(linkTables.map(getTableName));
  const isLink = (name: string) => links.has(name);
  const profileNames = new Set(profileTables.map(getTableName));
  const isProfile = (name: string) => profileNames.has(name);

  async function usersOf(db: JournalReader, optionId: string): Promise<OptionUsers> {
    return {
      records: (await references.count(db, table, [optionId], (name, owned) => !owned && !isLink(name) && !isProfile(name))) + (await countCustom(db, optionId)),
      links: await references.count(db, table, [optionId], isLink),
      history: await references.count(db, table, [optionId], (_name, owned) => owned),
      profile: (await references.count(db, table, [optionId], isProfile)) > 0,
    };
  }

  async function clearCustom(tx: JournalTx, optionId: string) {
    for (const { field, table: records } of await customFields(tx)) {
      await tx.execute(sql`UPDATE ${records} SET custom = ${stripped(field.id, [optionId])} WHERE ${inIdOrder(records, holds(field.id, [optionId]))}`);
    }
  }

  async function deleteOptions(tx: JournalTx, deleted: readonly Row[], replacements: OptionListSave["replacements"], cleared: readonly string[]) {
    for (const row of deleted) {
      if (cleared.includes(row.id)) {
        if (!references.clearable(table)) {
          throw new Refusal(409, copy.server.optionLists.notClearableError(row.name));
        }
        await references.clear(tx, table, row.id);
        await clearCustom(tx, row.id);
        continue;
      }
      const users = await usersOf(tx, row.id);
      const replacement = replacements[row.id];
      if (isInUse(users) && !replacement) {
        throw new Refusal(409, copy.server.optionLists.inUseError(row.name, users));
      }
      if (replacement) {
        await references.move(tx, table, row.id, replacement);
        await moveCustom(tx, row.id, replacement);
      }
    }
    if (deleted.length > 0) {
      await tx.delete(table).where(
        and(
          inArray(
            table.id,
            deleted.map((row) => row.id),
          ),
          inList,
        ),
      );
    }
  }

  return {
    definition,
    nameUnique: optionNameUnique(getTableName(table)),

    async list(db) {
      return (await rows(db)).map(toOption);
    },

    async add(tx, input) {
      const created: OptionCreate = typeof input === "string" ? { name: input } : input;
      if (created.color === undefined && created.extras === undefined) {
        const [option] = await append(tx, [created.name]);
        if (!option) throw new Error("insert returned no option");
        return option;
      }
      await hold(tx);
      const existing = (await tx.select({ position: table.position, color: table.color }).from(table).where(inList)) as { position: number; color: string }[];
      const position = existing.reduce((last, row) => Math.max(last, row.position), -1) + 1;
      if (created.color !== undefined) await checkColors(tx, [{ name: created.name, color: created.color, extras: {} }]);
      const color =
        created.color ??
        (definition.color === "own"
          ? newColorHex
          : nextColor(
              await paletteIds(tx),
              existing.map((row) => row.color),
            ));
      if (!color) throw new Refusal(409, paletteEmpty);
      const [row] = (await insert(tx, [values({ name: created.name, color, extras: { ...extrasDefaults(definition), ...created.extras } }, position)])) as Row[];
      if (!row) throw new Error("insert returned no option");
      return toOption(row);
    },

    async save(tx, { options, deleted, replacements, cleared = [] }) {
      await readDefinitions(tx, undefined, { lock: true });
      await hold(tx);
      await checkColors(tx, options);
      const current = (await tx.select().from(table).where(inList).orderBy(asc(table.id)).for("update")) as Row[];
      const byId = new Map(current.map((row) => [row.id, row]));
      const kept = new Set(options.flatMap((option) => (option.id ? [option.id] : [])));
      if ([...kept, ...deleted].some((id) => !byId.has(id))) {
        throw new Refusal(409, copy.server.optionLists.optionsDeletedError(definition.labels));
      }
      if (current.some((row) => !kept.has(row.id) && !deleted.includes(row.id))) {
        throw new Refusal(409, copy.server.optionLists.optionsAddedError(definition.labels));
      }

      await deleteOptions(
        tx,
        current.filter((row) => deleted.includes(row.id)),
        replacements,
        cleared,
      );

      const updates = options.flatMap((option, position) => {
        const row = option.id ? byId.get(option.id) : undefined;
        if (!row) return [];
        const next = values(option, position);
        return isUnchanged(row, next) ? [] : [{ row, next }];
      });
      for (const { row, next } of updates) {
        if (next.name !== row.name) await update(tx, row.id, { name: row.id });
      }
      for (const { row, next } of updates) await update(tx, row.id, next);

      const inserts = options.flatMap((option, position) => (option.id ? [] : [values(option, position)]));
      if (inserts.length > 0) await insert(tx, inserts);

      return (await rows(tx)).map(toOption);
    },

    seed: append,

    clearable: () => references.clearable(table),

    usages: usersOf,
  };
}
