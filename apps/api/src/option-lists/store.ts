import {
  extrasDefaults,
  newColorHex,
  nextColor,
  type Option,
  type OptionDraft,
  type OptionListDefinition,
  type OptionListSave,
  type OptionUsers,
  optionUsersText,
} from "@nextrole/shared";
import { and, asc, count, eq, getTableName, inArray, max, sql } from "drizzle-orm";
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

// User lists share one options table: `column` = `id` picks this list's rows, `values` go on each new row, and `hold`
// keeps the list from being deleted until the write ends (false when it is gone already).
interface ListScope {
  column: PgColumn;
  id: string;
  values: Record<string, unknown>;
  hold: (tx: JournalTx) => Promise<boolean>;
}

export const listGone = "This list was deleted. Reload the page.";
const paletteEmpty = "Add a color to the Palette first.";

export interface OptionListStore {
  definition: OptionListDefinition;
  // The unique index on option names, which a write racing another add or rename can hit.
  nameUnique: string;
  list: (db: JournalDb) => Promise<Option[]>;
  add: (tx: JournalTx, name: string) => Promise<Option>;
  save: (tx: JournalTx, save: OptionListSave) => Promise<Option[]>;
  // Appends options by name, each with the next Palette color, for a list a field change fills.
  seed: (tx: JournalTx, names: readonly string[]) => Promise<Option[]>;
  usages: (db: JournalDb, optionId: string) => Promise<OptionUsers>;
  clearable: () => boolean;
}

export interface StoreContext {
  palette: OptionTable;
  references: References;
  entities: readonly EntityRegistration[];
  linkTables: readonly PgTable[];
}

type Row = Record<string, unknown> & { id: string; name: string; position: number; color: string };
type Values = Record<string, unknown>;

export function createOptionListStore(
  { definition, table, scope }: OptionListRegistration,
  { palette, references, entities, linkTables }: StoreContext,
): OptionListStore {
  const inList = scope ? eq(scope.column, scope.id) : undefined;
  const plural = definition.labels.plural.toLowerCase();

  const toOption = (row: Row): Option => optionOf(definition, row);

  function values(draft: OptionDraft, position: number): Values {
    return { name: draft.name, position, color: draft.color, ...draft.extras };
  }

  async function hold(tx: JournalTx) {
    if (scope && !(await scope.hold(tx))) throw new Refusal(404, listGone);
  }

  // A list's columns depend on its extras, so Drizzle cannot type these values; parseOptionListSave checked them.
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

  async function rows(db: JournalReader): Promise<Row[]> {
    return (await db.select().from(table).where(inList).orderBy(asc(table.position), asc(table.name))) as Row[];
  }

  // Held until the write ends, so no color it picks is deleted under it.
  async function paletteIds(tx: JournalTx): Promise<string[]> {
    // Locked in id order, as every write locks several rows of one table, then read in the Palette's order.
    await tx.select({ id: palette.id }).from(palette).orderBy(asc(palette.id)).for("key share");
    const colors = await tx.select({ id: palette.id }).from(palette).orderBy(asc(palette.position), asc(palette.name));
    return colors.map((row) => row.id as string);
  }

  // New options go after the last one, each with the next Palette color in turn.
  async function append(tx: JournalTx, names: readonly string[]): Promise<Option[]> {
    await hold(tx);
    if (names.length === 0) return [];
    const [last] = await tx.select({ position: max(table.position), options: count() }).from(table).where(inList);
    const start = ((last?.position as number | null) ?? -1) + 1;
    const colors = definition.color === "own" ? [] : await paletteIds(tx);
    const added = names.map((name, index) => {
      const color = definition.color === "own" ? newColorHex : nextColor(colors, (last?.options ?? 0) + index);
      if (!color) throw new Refusal(409, paletteEmpty);
      return values({ name, color, extras: extrasDefaults(definition) }, start + index);
    });
    return ((await insert(tx, added)) as Row[]).map(toOption);
  }

  async function checkColors(tx: JournalTx, options: readonly OptionDraft[]) {
    if (definition.color === "own") return;
    const known = new Set(await paletteIds(tx));
    if (options.some((option) => !known.has(option.color))) {
      throw new Refusal(409, "A color was deleted from the Palette since this list was loaded. Reload and try again.");
    }
  }

  // Custom list values are option ids inside a record's `custom` JSONB, which no foreign key sees.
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

  async function usersOf(db: JournalReader, optionId: string): Promise<OptionUsers> {
    return {
      records: (await references.count(db, table, [optionId], (name) => !isLink(name))) + (await countCustom(db, optionId)),
      links: await references.count(db, table, [optionId], isLink),
    };
  }

  async function clearCustom(tx: JournalTx, optionId: string) {
    for (const { field, table: records } of await customFields(tx)) {
      await tx.execute(sql`UPDATE ${records} SET custom = ${stripped(field.id, [optionId])} WHERE ${inIdOrder(records, holds(field.id, [optionId]))}`);
    }
  }

  async function deleteOptions(
    tx: JournalTx,
    deleted: readonly Row[],
    replacements: OptionListSave["replacements"],
    cleared: readonly string[],
  ) {
    for (const row of deleted) {
      if (cleared.includes(row.id)) {
        if (!references.clearable(table)) {
          throw new Refusal(409, `${definition.labels.singular} “${row.name}” can't be cleared from records. Choose what replaces it.`);
        }
        await references.clear(tx, table, row.id);
        await clearCustom(tx, row.id);
        continue;
      }
      const users = await usersOf(tx, row.id);
      const replacement = replacements[row.id];
      if (users.records + users.links > 0 && !replacement) {
        throw new Refusal(409, `${definition.labels.singular} “${row.name}” is used by ${optionUsersText(users)}. Choose what replaces it.`);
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

    async add(tx, name) {
      const [option] = await append(tx, [name]);
      if (!option) throw new Error("insert returned no option");
      return option;
    },

    async save(tx, { options, deleted, replacements, cleared = [] }) {
      // Fields before options, the order record writes and field changes lock in: a field turned into this list
      // meanwhile is counted, and no lock waits on another the other way round.
      await readDefinitions(tx, undefined, { lock: true });
      await hold(tx);
      // The Palette before this list's options: a Palette save holds its colors, then recolors the options that used
      // the ones it deletes.
      await checkColors(tx, options);
      const current = (await tx.select().from(table).where(inList).orderBy(asc(table.id)).for("update")) as Row[];
      const byId = new Map(current.map((row) => [row.id, row]));
      const kept = new Set(options.flatMap((option) => (option.id ? [option.id] : [])));
      if ([...kept, ...deleted].some((id) => !byId.has(id))) {
        throw new Refusal(409, `Some ${plural} were deleted since this list was loaded. Reload and try again.`);
      }
      if (current.some((row) => !kept.has(row.id) && !deleted.includes(row.id))) {
        throw new Refusal(409, `Some ${plural} were added since this list was loaded. Reload and try again.`);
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
      // Names are unique: park renamed options on their id first, so names can swap within one save.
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
