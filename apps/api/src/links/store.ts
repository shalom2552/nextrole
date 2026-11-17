import {
  type EntityRecord,
  entityTitle,
  type FieldOfKind,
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
  type RecordSubtitle,
  recordSubtitle,
  sortLinks,
} from "@nextrole/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { updateChanged } from "../db/update.js";
import { registrationOf } from "../entities/registration.js";
import { type EntityStore, OptionGone, RecordGone } from "../entities/store.js";
import type { JournalDb, JournalReader, JournalTx } from "../journal/journal.js";
import { builtInOptions, holdOptions, type ListsContext, optionSource } from "../option-lists/parts.js";
import { type LinkTable, linkSideColumn } from "./table.js";

export const linkGone = "There is no such link.";

export interface LinkStore {
  link: LinkDefinition;
  table: LinkTable;
  sides: Record<string, EntityStore>;
  list: (db: JournalDb, side: string, recordId: string) => Promise<LinkRowOf[]>;
  get: (db: JournalDb, id: string) => Promise<LinkOf | undefined>;
  create: (tx: JournalTx, sideIds: Readonly<Record<string, string>>, fields: LinkFields) => Promise<LinkWithSidesOf>;
  update: (tx: JournalTx, id: string, patch: LinkPatch) => Promise<LinkOf>;
  remove: (tx: JournalTx, id: string) => Promise<LinkOf>;
}

function subtitleText({ field, value }: RecordSubtitle, names: ReadonlyMap<string, string>): string | null {
  if (field.kind === "singleOption") return names.get(value as string) ?? null;
  if (field.kind === "multiOption") return [...names].flatMap(([id, name]) => ((value as string[]).includes(id) ? [name] : [])).join(", ") || null;
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

export function createLinkStore(link: LinkDefinition, table: LinkTable, entities: readonly EntityStore[], { lists }: ListsContext): LinkStore {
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

  // Names by id, in the list's order.
  async function optionNames(db: JournalReader, field: FieldOfKind<"singleOption" | "multiOption">, ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const { table: options, scope } = optionSource(lists, field.list);
    const rows = await db
      .select({ id: options.id, name: options.name })
      .from(options)
      .where(and(inArray(options.id, [...new Set(ids)]), scope))
      .orderBy(asc(options.position), asc(options.name));
    return new Map(rows.map((row) => [row.id as string, row.name as string]));
  }

  // Every record's subtitle, with one query for the names when it is an option field.
  async function subtitles(db: JournalReader, store: EntityStore, records: readonly EntityRecord[]): Promise<Map<string, string | null>> {
    const found = records.map((record) => [record.id, recordSubtitle(store.type, record.values)] as const);
    const field = found.find(([, subtitle]) => subtitle)?.[1]?.field;
    const picked = found.flatMap(([, subtitle]) => (subtitle ? [subtitle.value].flat() : [])) as string[];
    const names = field?.kind === "singleOption" || field?.kind === "multiOption" ? await optionNames(db, field, picked) : new Map<string, string>();
    return new Map(found.map(([id, subtitle]) => [id, subtitle && subtitleText(subtitle, names)]));
  }

  // Records of one side as the other side's list shows them, by id. A record that is gone has none.
  async function ends(db: JournalReader, side: string, ids: readonly string[]): Promise<Map<string, LinkOtherSide>> {
    const store = sides[side] as EntityStore;
    const records = await store.getMany(db, [...new Set(ids)]);
    const subtitleOf = await subtitles(db, store, records);
    return new Map(
      records.map((record) => [record.id, { id: record.id, title: entityTitle(store.type, record), subtitle: subtitleOf.get(record.id) ?? null }]),
    );
  }

  async function get(db: JournalReader, id: string): Promise<LinkOf | undefined> {
    const [row] = await selectLinks(db).where(eq(table.id, id));
    return row && toLink(row);
  }

  // Before the link's row, as a record write holds its options.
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
      const others = await ends(db, other, rows.map((row) => row[otherKey] as string));
      return sortLinks(
        rows.flatMap((row) => {
          const end = others.get(row[otherKey] as string);
          return end ? [{ ...row, other: end }] : [];
        }),
      );
    },

    get,

    async create(tx, sideIds, fields) {
      await holdRole(tx, fields.roleId);
      const [row] = await tx.insert(table).values({ ...sideIds, ...fields }).returning({ id: table.id });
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
