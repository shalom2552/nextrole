import {
  type EntitySlug,
  entityTypes,
  isNewList,
  type OptionListRef,
  optionLists,
  type StarterList,
  type StarterOption,
  starterFields,
  starterOptions,
} from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { journaledTables } from "../db/journaled-tables.js";
import { entityRegistrations } from "../entities/parts.js";
import { linkRegistrations } from "../links/parts.js";
import { Refusal } from "../errors.js";
import { createFieldStores } from "../field-stores.js";
import { type JournalDb, type JournalTx, withoutJournal } from "../journal/journal.js";
import { palette } from "../option-lists/palette.js";
import { apiOptionListParts } from "../option-lists/parts.js";
import type { OptionTable } from "../option-lists/store.js";
import { userLists } from "../option-lists/user-tables.js";
import { readDefinitions } from "./store.js";
import { installedStarterFields } from "./table.js";

// Runs on a fresh database only, so a default the user deleted never comes back. Colors go first: the others pick
// theirs by name.
async function installStarterOptions(tx: JournalTx) {
  const isEmpty = async (table: OptionTable) => (await tx.select({ id: table.id }).from(table).limit(1)).length === 0;
  if (await isEmpty(palette)) {
    await tx.insert(palette).values(starterOptions.palette.map(({ name, hex }, position) => ({ name, position, color: hex })));
  }
  const colors = new Map((await tx.select({ id: palette.id, name: palette.name }).from(palette)).map((color) => [color.name, color.id]));
  for (const { slug } of optionLists) {
    if (slug === "palette") continue;
    const { table } = apiOptionListParts[slug];
    const options: readonly StarterOption[] = starterOptions[slug];
    if (options.length === 0 || !(await isEmpty(table))) continue;
    // A list's columns depend on its extras, so Drizzle cannot type these values.
    await tx.insert(table).values(options.map(({ name, color, extras }, position) => ({ name, position, color: colors.get(color), ...extras })) as never);
  }
}

// Runs on every start, after migrations, and on a fresh database first fills the built-in lists. A system write: the user
// never made it, so it is no undo step. A field whose name the type already has counts as installed, so a database that
// made its own copy gets no second one. A refusal the user can fix in the app (an empty Colors list) installs nothing
// and is returned, so the api still starts and the next start tries again.
export async function installStarterFields(db: JournalDb): Promise<Refusal | null> {
  const { customFields, userLists: lists } = createFieldStores({ tables: journaledTables, entities: entityRegistrations, links: linkRegistrations });

  async function listOf(tx: JournalTx, list: OptionListRef | StarterList): Promise<OptionListRef> {
    if (!isNewList(list)) return list;
    const [existing] = await tx
      .select({ id: userLists.id })
      .from(userLists)
      .where(sql`lower(${userLists.title}) = lower(${list.new})`);
    if (existing) return existing.id;
    const made = await lists.create(tx, { title: list.new });
    await lists.options(made).seed(tx, list.options);
    return made.id;
  }

  try {
    await withoutJournal(db, async (tx) => {
      // Two processes starting at once would both read nothing installed, and the second would then fail on a label.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('installed_starter_fields'))`);
      const installed = await tx.select().from(installedStarterFields);
      if (installed.length === 0) await installStarterOptions(tx);
      const done = new Map<EntitySlug, Set<string>>();
      for (const row of installed) {
        const type = row.entityType as EntitySlug;
        done.set(type, (done.get(type) ?? new Set()).add(row.key));
      }
      for (const type of entityTypes) {
        const pending = starterFields[type.slug].filter((field) => !done.get(type.slug)?.has(field.key));
        if (pending.length === 0) continue;
        const names = [...type.fields, ...(await readDefinitions(tx, type.slug))].map((field) => field.label.toLowerCase());
        for (const { key, ...draft } of pending) {
          if (!names.includes(draft.label.toLowerCase())) await customFields.create(tx, type.slug, draft, (list) => listOf(tx, list));
          await tx.insert(installedStarterFields).values({ entityType: type.slug, key });
        }
      }
    });
    return null;
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
}
