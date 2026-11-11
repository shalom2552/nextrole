import {
  extrasDefaults,
  newColourHex,
  nextColour,
  type Option,
  type OptionDraft,
  type OptionListDefinition,
  type OptionListSave,
  usageText,
} from "@jobtracker/shared";
import { asc, count, eq, inArray, max } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { JournalDb, JournalTx } from "../journal/journal.js";
import type { OptionUsages } from "./usages.js";

export type OptionTable = PgTable & { id: PgColumn; name: PgColumn; position: PgColumn; colour: PgColumn };

export interface OptionListRegistration {
  definition: OptionListDefinition;
  table: OptionTable;
}

// A save or add the current data refuses; the route answers with `status` and `message`.
export class OptionListRefusal extends Error {
  constructor(
    readonly status: 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export interface OptionListStore {
  definition: OptionListDefinition;
  list: (db: JournalDb) => Promise<Option[]>;
  add: (tx: JournalTx, name: string) => Promise<Option>;
  save: (tx: JournalTx, save: OptionListSave) => Promise<Option[]>;
  usages: (db: JournalDb, optionId: string) => Promise<number>;
}

interface StoreContext {
  palette: OptionTable;
  usages: OptionUsages;
}

type Row = Record<string, unknown> & { id: string; name: string; position: number; colour: string };
type Values = Record<string, unknown>;

export function createOptionListStore(
  { definition, table }: OptionListRegistration,
  { palette, usages }: StoreContext,
): OptionListStore {
  const extraKeys = Object.keys(definition.extras);
  const plural = definition.labels.plural.toLowerCase();

  function toOption(row: Row): Option {
    return {
      id: row.id,
      name: row.name,
      position: row.position,
      colour: row.colour,
      extras: Object.fromEntries(extraKeys.map((key) => [key, row[key]])),
    };
  }

  function values(draft: OptionDraft, position: number): Values {
    return { name: draft.name, position, colour: draft.colour, ...draft.extras };
  }

  // A list's columns depend on its extras, so Drizzle cannot type these values; parseOptionListSave checked them.
  function insert(tx: JournalTx, rows: Values[]) {
    return tx
      .insert(table)
      .values(rows as never)
      .returning();
  }

  function update(tx: JournalTx, id: string, next: Values) {
    return tx
      .update(table)
      .set(next as never)
      .where(eq(table.id, id));
  }

  function isUnchanged(row: Row, next: Values): boolean {
    return Object.entries(next).every(([key, value]) => Object.is(row[key], value));
  }

  async function rows(db: JournalDb | JournalTx): Promise<Row[]> {
    return (await db.select().from(table).orderBy(asc(table.position), asc(table.name))) as Row[];
  }

  async function paletteIds(tx: JournalTx): Promise<string[]> {
    const colours = await tx.select({ id: palette.id }).from(palette).orderBy(asc(palette.position), asc(palette.name));
    return colours.map((row) => row.id as string);
  }

  async function newColour(tx: JournalTx): Promise<string> {
    if (definition.colour === "own") return newColourHex;
    const [counted] = await tx.select({ options: count() }).from(table);
    const colour = nextColour(await paletteIds(tx), counted?.options ?? 0);
    if (!colour) throw new OptionListRefusal(409, "Add a colour to the Palette first.");
    return colour;
  }

  async function checkColours(tx: JournalTx, options: readonly OptionDraft[]) {
    if (definition.colour === "own") return;
    const known = new Set(await paletteIds(tx));
    if (options.some((option) => !known.has(option.colour))) {
      throw new OptionListRefusal(409, "A colour was deleted from the Palette since this list was loaded. Reload and try again.");
    }
  }

  async function deleteOptions(tx: JournalTx, deleted: readonly Row[], replacements: OptionListSave["replacements"]) {
    for (const row of deleted) {
      const used = await usages.count(tx, table, row.id);
      const replacement = replacements[row.id];
      if (used > 0 && !replacement) {
        throw new OptionListRefusal(
          409,
          `${definition.labels.singular} "${row.name}" is used by ${usageText(used)}. Choose what replaces it.`,
        );
      }
      if (replacement) await usages.move(tx, table, row.id, replacement);
    }
    if (deleted.length > 0) {
      await tx.delete(table).where(
        inArray(
          table.id,
          deleted.map((row) => row.id),
        ),
      );
    }
  }

  return {
    definition,

    async list(db) {
      return (await rows(db)).map(toOption);
    },

    async add(tx, name) {
      const [last] = await tx.select({ position: max(table.position) }).from(table);
      const draft = { name, colour: await newColour(tx), extras: extrasDefaults(definition) };
      const [row] = await insert(tx, [values(draft, ((last?.position as number | null) ?? -1) + 1)]);
      return toOption(row as Row);
    },

    async save(tx, { options, deleted, replacements }) {
      const current = (await tx.select().from(table).for("update")) as Row[];
      const byId = new Map(current.map((row) => [row.id, row]));
      const kept = new Set(options.flatMap((option) => (option.id ? [option.id] : [])));
      if ([...kept, ...deleted].some((id) => !byId.has(id))) {
        throw new OptionListRefusal(409, `Some ${plural} were deleted since this list was loaded. Reload and try again.`);
      }
      if (current.some((row) => !kept.has(row.id) && !deleted.includes(row.id))) {
        throw new OptionListRefusal(409, `Some ${plural} were added since this list was loaded. Reload and try again.`);
      }
      await checkColours(tx, options);

      await deleteOptions(
        tx,
        current.filter((row) => deleted.includes(row.id)),
        replacements,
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

    usages(db, optionId) {
      return usages.count(db, table, optionId);
    },
  };
}
