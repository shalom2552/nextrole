import {
  type CustomFieldDraft,
  type EntitySlug,
  entityTypes,
  isNewList,
  type OptionListRef,
  optionLists,
  type StarterList,
  type StarterOption,
  starterFields,
  starterOptions,
  switchesOff,
  namedOptions,
} from "@nextrole/shared";
import { and, sql } from "drizzle-orm";
import { journaledTables } from "../db/journaled-tables.js";
import { entityRegistrations } from "../entities/parts.js";
import { linkRegistrations } from "../links/parts.js";
import { Refusal } from "../errors.js";
import { createFieldStores, multiPickLinks } from "../field-stores.js";
import { type JournalDb, type JournalTx, withoutJournal } from "../journal/journal.js";
import { palette } from "../option-lists/palette.js";
import { apiOptionListParts, optionSource } from "../option-lists/parts.js";
import type { OptionTable } from "../option-lists/store.js";
import { readDefinitions } from "./store.js";
import { installedStarterFields } from "./table.js";

const colorIds = async (tx: JournalTx) => new Map((await tx.select({ id: palette.id, name: palette.name }).from(palette)).map((color) => [color.name, color.id as string]));

async function coloredOptions(tx: JournalTx, options: readonly { name: string; color: string }[]) {
  const colors = await colorIds(tx);
  return options.map(({ name, color }) => ({ name, color: colors.get(color) }));
}

async function installStarterOptions(tx: JournalTx) {
  const isEmpty = async (table: OptionTable) => (await tx.select({ id: table.id }).from(table).limit(1)).length === 0;
  if (await isEmpty(palette)) {
    await tx.insert(palette).values(starterOptions.palette.map(({ name, hex }, position) => ({ name, position, color: hex })));
  }
  const colors = await colorIds(tx);
  for (const { slug } of optionLists) {
    if (slug === "palette") continue;
    const { table } = apiOptionListParts[slug];
    const options: readonly StarterOption[] = starterOptions[slug];
    if (options.length === 0 || !(await isEmpty(table))) continue;
    await tx.insert(table).values(options.map(({ name, color, extras }, position) => ({ name, position, color: colors.get(color), ...extras })) as never);
  }
}

export async function writeStarters(tx: JournalTx): Promise<void> {
  const { customFields, userLists: lists } = createFieldStores({ tables: journaledTables, entities: entityRegistrations, links: linkRegistrations, optionLinks: multiPickLinks(entityRegistrations) });

  async function listOf(list: OptionListRef | StarterList): Promise<OptionListRef> {
    if (!isNewList(list)) return list;
    const existing = await lists.byTitle(tx, list.new);
    if (existing) return existing.id;
    const made = await lists.create(tx, { title: list.new });
    if ("colored" in list) await lists.update(tx, made.id, { colored: true });
    await lists.options(made).seed(tx, "colored" in list ? await coloredOptions(tx, list.options) : namedOptions(list.options));
    return made.id;
  }

  async function optionNamed(list: OptionListRef, name: string): Promise<string | undefined> {
    const { table, scope } = optionSource(apiOptionListParts, list);
    const [found] = await tx
      .select({ id: table.id })
      .from(table)
      .where(and(scope, sql`lower(${table.name}) = lower(${name})`));
    return found?.id as string | undefined;
  }

  async function draftOf({ key: _, done: doneName, ...field }: (typeof starterFields)[EntitySlug][number]): Promise<CustomFieldDraft> {
    if (field.kind !== "list") return { ...switchesOff, ...field };
    const list = await listOf(field.list);
    const done = doneName === undefined ? undefined : await optionNamed(list, doneName);
    return { ...switchesOff, ...field, list, ...(done !== undefined && { done }) };
  }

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
    for (const field of pending) {
      if (!names.includes(field.label.toLowerCase())) await customFields.create(tx, type.slug, await draftOf(field), async (list) => list);
      await tx.insert(installedStarterFields).values({ entityType: type.slug, key: field.key });
    }
  }
}

export async function installStarterFields(db: JournalDb): Promise<Refusal | null> {
  try {
    await withoutJournal(db, writeStarters);
    return null;
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
}
