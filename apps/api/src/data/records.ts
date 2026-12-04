import { entityTitle, type ExportFile, fieldText, linkedRecordsOf, linkIdKey, linkSideNames, linkSideType } from "@nextrole/shared";
import type { EntityStore } from "../entities/store.js";
import type { JournalReader } from "../journal/journal.js";
import type { LinkStore } from "../links/store.js";
import { optionsOf } from "../views/cut.js";

export async function readableRecords(db: JournalReader, stores: readonly EntityStore[], links: readonly LinkStore[]): Promise<ExportFile["records"]> {
  const out: ExportFile["records"] = {};
  const titles = new Map<string, string>();
  for (const store of stores) {
    const type = await store.resolve(db);
    const records = [...(await store.list(db)), ...(await store.list(db, true))];
    const context = { options: await optionsOf(db, type), linked: linkedRecordsOf(records) };
    for (const record of records) titles.set(record.id, entityTitle(type, record));
    out[type.slug] = records.map((record) => Object.fromEntries(type.fields.map((field) => [field.label, fieldText(field, record, context)])));
  }
  for (const { link, all } of links) {
    const sides = linkSideNames(link);
    out[link.slug] = (await all(db)).map((row) => ({
      ...Object.fromEntries(sides.map((side) => [linkSideType(link, side).labels.title.one, titles.get(row[linkIdKey(side)] as string) ?? ""])),
      [link.roleList.labels.title.one]: row.role?.name ?? "",
    }));
  }
  return out;
}
