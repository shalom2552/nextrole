import { currencyKey, emptyProfile, isEmptyValue, type Profile, type ProfilePatch, profileFields } from "@nextrole/shared";
import { eq, getTableColumns, getTableName, inArray, type SQL, sql } from "drizzle-orm";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import { updateChanged } from "../db/update.js";
import { OptionGone } from "../entities/store.js";
import { hasColumn, kindPart, type Row } from "../entities/kinds.js";
import { qualified } from "../entities/table.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { apiOptionListParts as lists, builtInOptions, holdOptions } from "../option-lists/parts.js";
import { profile, profileLink } from "./table.js";

export interface ProfileStore {
  get: (db: JournalReader) => Promise<Profile>;
  update: (tx: JournalTx, patch: ProfilePatch) => Promise<Profile>;
}

const columnFields = profileFields.filter(hasColumn);
const linkFields = profileFields.flatMap((field) => (field.kind === "multiOption" ? [field] : []));

function pickedIds(field: (typeof linkFields)[number]): SQL<string[]> {
  const link = profileLink(field.key);
  const options = builtInOptions(lists, field.list);
  const [optionId, id] = [qualified(link.optionId), qualified(options.id)];
  return sql`ARRAY(SELECT ${optionId} FROM ${link} JOIN ${options} ON ${id} = ${optionId} WHERE ${qualified(link.recordId)} = ${qualified(profile.id)} ORDER BY ${qualified(options.position)}, ${qualified(options.name)}, ${id})`;
}

function toProfile(row: Row): Profile {
  return {
    ...Object.fromEntries(profileFields.map((field) => [field.key, kindPart(field).read(field, row)])),
    [currencyKey]: row[currencyKey] ?? null,
  } as Profile;
}

function columnValues(patch: ProfilePatch): Row {
  const values: Row = Object.assign({}, ...columnFields.filter((field) => Object.hasOwn(patch, field.key)).map((field) => kindPart(field).write(field, patch[field.key])));
  if (Object.hasOwn(patch, currencyKey)) values[currencyKey] = patch[currencyKey];
  return values;
}

async function holdPicked(tx: JournalTx, patch: ProfilePatch) {
  const picked = new Map<string, string[]>();
  for (const field of profileFields) {
    if (!Object.hasOwn(patch, field.key) || (field.kind !== "singleOption" && field.kind !== "multiOption")) continue;
    const value = patch[field.key];
    const ids = Array.isArray(value) ? (value as string[]) : typeof value === "string" ? [value] : [];
    picked.set(field.list, [...(picked.get(field.list) ?? []), ...ids]);
  }
  const byTable = [...picked].toSorted(([a], [b]) => compareKeys(getTableName(builtInOptions(lists, a)), getTableName(builtInOptions(lists, b))));
  for (const [list, ids] of byTable) if (!(await holdOptions(tx, lists, list, [...new Set(ids)]))) throw new OptionGone();
}

async function writeLinks(tx: JournalTx, id: string, patch: ProfilePatch) {
  for (const field of linkFields) {
    if (!Object.hasOwn(patch, field.key)) continue;
    const link = profileLink(field.key);
    const next: readonly string[] = (patch[field.key] as readonly string[] | undefined) ?? [];
    const current = await tx.select({ id: link.id, optionId: link.optionId }).from(link).where(eq(link.recordId, id));
    const removed = current.filter((row) => !next.includes(row.optionId)).map((row) => row.id);
    const added = next.filter((optionId) => !current.some((row) => row.optionId === optionId));
    if (removed.length > 0) await tx.delete(link).where(inIdOrder(link, inArray(link.id, removed.toSorted(compareKeys)), "update"));
    if (added.length > 0) await tx.insert(link).values(added.map((optionId) => ({ recordId: id, optionId })));
  }
}

export function createProfileStore(): ProfileStore {
  async function get(db: JournalReader): Promise<Profile> {
    const picked = Object.fromEntries(linkFields.map((field) => [field.key, pickedIds(field)]));
    const [row] = await db.select({ ...getTableColumns(profile), ...picked }).from(profile);
    return row ? toProfile(row) : emptyProfile;
  }

  async function update(tx: JournalTx, patch: ProfilePatch): Promise<Profile> {
    await holdPicked(tx, patch);
    const [row] = await tx.select({ id: profile.id }).from(profile).for("update");
    let id = row?.id;
    if (!id) {
      if (Object.values(patch).every(isEmptyValue)) return get(tx);
      const [inserted] = await tx.insert(profile).values(columnValues(patch)).onConflictDoNothing().returning({ id: profile.id });
      if (!inserted) return update(tx, patch);
      id = inserted.id;
    } else {
      await updateChanged(tx, profile, id, columnValues(patch));
    }
    await writeLinks(tx, id, patch);
    return get(tx);
  }

  return { get, update };
}
