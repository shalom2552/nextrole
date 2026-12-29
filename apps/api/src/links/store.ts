import {
  copy,
  type LinkDefinition,
  type LinkFields,
  type LinkOf,
  type LinkOtherSide,
  type LinkPatch,
  type LinkRowOf,
  type LinkWithSidesOf,
  linkIdKey,
  linkSideNames,
  linkSideType,
  otherLinkSide,
  relatedRecord,
  sortLinks,
} from "@nextrole/shared";
import { eq } from "drizzle-orm";
import { updateChanged } from "../db/update.js";
import { registrationOf } from "../entities/registration.js";
import { type EntityStore, OptionGone, RecordGone } from "../entities/store.js";
import type { JournalDb, JournalReader, JournalTx } from "../journal/journal.js";
import { createSubtitles } from "../entities/subtitles.js";
import { builtInOptions, holdOptions, type ListsContext } from "../option-lists/parts.js";
import { type LinkTable, linkSideColumn } from "./table.js";

export const linkGone = copy.server.links.noLinkError;

export interface LinkStore {
  link: LinkDefinition;
  table: LinkTable;
  sides: Record<string, EntityStore>;
  list: (db: JournalDb, side: string, recordId: string) => Promise<LinkRowOf[]>;
  get: (db: JournalDb, id: string) => Promise<LinkOf | undefined>;
  all: (db: JournalReader) => Promise<LinkOf[]>;
  create: (tx: JournalTx, sideIds: Readonly<Record<string, string>>, fields: LinkFields) => Promise<LinkWithSidesOf>;
  update: (tx: JournalTx, id: string, patch: LinkPatch) => Promise<LinkOf>;
  remove: (tx: JournalTx, id: string) => Promise<LinkOf>;
}

export function createLinkStore(link: LinkDefinition, table: LinkTable, entities: readonly EntityStore[], { lists }: ListsContext): LinkStore {
  const subtitles = createSubtitles({ lists });
  const sideNames = linkSideNames(link);
  const sides = Object.fromEntries(sideNames.map((side) => [side, registrationOf(entities, linkSideType(link, side).slug)]));
  const roles = builtInOptions(lists, link.roleList.slug);
  const columns = {
    id: table.id,
    ...Object.fromEntries(sideNames.map((side) => [linkIdKey(side), linkSideColumn(table, side)])),
    roleId: table.roleId,
    roleName: roles.name,
  };

  const selectLinks = (db: JournalReader) => db.select(columns).from(table).leftJoin(roles, eq(table.roleId, roles.id));

  function toLink({ roleId, roleName, ...row }: Record<string, unknown>): LinkOf {
    const role = typeof roleId === "string" && typeof roleName === "string" ? { id: roleId, name: roleName } : null;
    return { ...row, role } as LinkOf;
  }

  async function ends(db: JournalReader, side: string, ids: readonly string[]): Promise<Map<string, LinkOtherSide>> {
    const store = sides[side] as EntityStore;
    const records = await store.getMany(db, [...new Set(ids)]);
    const subtitleOf = await subtitles.of(db, store.type, records);
    return new Map(
      records.map((record) => {
        const subtitle = subtitleOf.get(record.id) ?? null;
        return [record.id, { ...relatedRecord(store.type, { ...record, subtitleText: subtitle }), subtitle, values: record.values }];
      }),
    );
  }

  async function get(db: JournalReader, id: string): Promise<LinkOf | undefined> {
    const [row] = await selectLinks(db).where(eq(table.id, id));
    return row && toLink(row);
  }

  async function holdRole(tx: JournalTx, roleId: string | null | undefined) {
    if (roleId && !(await holdOptions(tx, lists, link.roleList.slug, [roleId]))) throw new OptionGone();
  }

  async function written(tx: JournalTx, id: string | undefined): Promise<LinkOf> {
    const found = id === undefined ? undefined : await get(tx, id);
    if (!found) throw new RecordGone(linkGone);
    return found;
  }

  return {
    link,
    table,
    sides,

    async list(db, side, recordId) {
      const other = otherLinkSide(link, side);
      const otherKey = linkIdKey(other);
      const rows = (await selectLinks(db).where(eq(linkSideColumn(table, side), recordId))).map(toLink);
      const others = await ends(
        db,
        other,
        rows.map((row) => row[otherKey] as string),
      );
      return sortLinks(
        rows.flatMap((row) => {
          const end = others.get(row[otherKey] as string);
          return end ? [{ ...row, other: end }] : [];
        }),
      );
    },

    get,

    async all(db) {
      return (await selectLinks(db).orderBy(table.id)).map(toLink);
    },

    async create(tx, sideIds, fields) {
      await holdRole(tx, fields.roleId);
      const [row] = await tx
        .insert(table)
        .values({ ...sideIds, ...fields })
        .returning({ id: table.id });
      if (!row) throw new Error("insert returned no link");
      const created = await written(tx, row.id as string);
      const withSides: Record<string, unknown> = { ...created };
      for (const side of sideNames) {
        const id = created[linkIdKey(side)] as string;
        const end = (await ends(tx, side, [id])).get(id);
        if (!end) throw new Error("a new link's record vanished during the write");
        withSides[side] = end;
      }
      return withSides as LinkWithSidesOf;
    },

    async update(tx, id, patch) {
      await holdRole(tx, patch.roleId);
      await updateChanged(tx, table, id, patch);
      return written(tx, id);
    },

    async remove(tx, id) {
      const found = await written(tx, id);
      await tx.delete(table).where(eq(table.id, id));
      return found;
    },
  };
}
