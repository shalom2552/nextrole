import { currencyKey, emptyProfile, idsOf, isEmptyValue, type Profile, type ProfilePatch, profileFields } from "@nextrole/shared";
import { getTableColumns, type SQL, sql } from "drizzle-orm";
import { updateChanged } from "../db/update.js";
import { OptionGone } from "../entities/store.js";
import { hasColumn, kindPart, type Row } from "../entities/kinds.js";
import { holdPickedOptions, writeLinkRows } from "../entities/option-links.js";
import { qualified } from "../entities/table.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { apiOptionListParts as lists, builtInOptions } from "../option-lists/parts.js";
import { profile, profileLink, profileLinkFields } from "./table.js";

export interface ProfileStore {
  get: (db: JournalReader) => Promise<Profile>;
  update: (tx: JournalTx, patch: ProfilePatch) => Promise<Profile>;
}

const columnFields = profileFields.filter(hasColumn);

function pickedIds(field: (typeof profileLinkFields)[number]): SQL<string[]> {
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

async function writeLinks(tx: JournalTx, id: string, patch: ProfilePatch) {
  for (const field of profileLinkFields) {
    if (!Object.hasOwn(patch, field.key)) continue;
    const link = profileLink(field.key);
    await writeLinkRows(tx, { link, other: link.optionId, otherKey: "optionId" }, [id], idsOf(patch[field.key]));
  }
}

export function createProfileStore(): ProfileStore {
  async function get(db: JournalReader): Promise<Profile> {
    const picked = Object.fromEntries(profileLinkFields.map((field) => [field.key, pickedIds(field)]));
    const [row] = await db.select({ ...getTableColumns(profile), ...picked }).from(profile);
    return row ? toProfile(row) : emptyProfile;
  }

  async function update(tx: JournalTx, patch: ProfilePatch): Promise<Profile> {
    if (!(await holdPickedOptions(tx, lists, profileFields, patch))) throw new OptionGone();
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
