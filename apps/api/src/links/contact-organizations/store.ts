import {
  type ContactOrganizationLink,
  type ContactOrganizationLinkRow,
  type ContactOrganizationLinkWithSides,
  type EntityRecord,
  entityTitle,
  type FieldOfKind,
  type LinkFields,
  type LinkOtherSide,
  type LinkPatch,
  type LinkSideName,
  linkSides,
  type RecordSubtitle,
  recordSubtitle,
  rolesList,
  sortLinks,
} from "@jobtracker/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { updateChanged } from "../../db/update.js";
import { type EntityStore, OptionGone, RecordGone } from "../../entities/store.js";
import type { JournalDb, JournalReader, JournalTx } from "../../journal/journal.js";
import { holdOptions, type ListsContext, optionSource, roles } from "../../option-lists/parts.js";
import { contactOrganizationLinks as links } from "./table.js";

export const linkGone = "There is no such link.";

type NewLink = Pick<ContactOrganizationLink, "contactId" | "organizationId"> & LinkFields;

export interface ContactOrganizationLinkStore {
  sides: Record<LinkSideName, EntityStore>;
  list: (db: JournalDb, side: LinkSideName, recordId: string) => Promise<ContactOrganizationLinkRow[]>;
  get: (db: JournalDb, id: string) => Promise<ContactOrganizationLink | undefined>;
  create: (tx: JournalTx, link: NewLink) => Promise<ContactOrganizationLinkWithSides>;
  update: (tx: JournalTx, id: string, patch: LinkPatch) => Promise<ContactOrganizationLink>;
  remove: (tx: JournalTx, id: string) => Promise<ContactOrganizationLink>;
}

const columns = { id: links.id, contactId: links.contactId, organizationId: links.organizationId, roleId: links.roleId, roleName: roles.name };

const selectLinks = (db: JournalReader) => db.select(columns).from(links).leftJoin(roles, eq(links.roleId, roles.id));

function toLink({ roleId, roleName, ...link }: { id: string; contactId: string; organizationId: string; roleId: string | null; roleName: string | null }) {
  return { ...link, role: roleId !== null && roleName !== null ? { id: roleId, name: roleName } : null };
}

function subtitleText({ field, value }: RecordSubtitle, names: ReadonlyMap<string, string>): string | null {
  if (field.kind === "singleOption") return names.get(value as string) ?? null;
  if (field.kind === "multiOption") return [...names].flatMap(([id, name]) => ((value as string[]).includes(id) ? [name] : [])).join(", ") || null;
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

export function createContactOrganizationLinkStore(sides: Record<LinkSideName, EntityStore>, { lists }: ListsContext): ContactOrganizationLinkStore {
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
  async function ends(db: JournalReader, side: LinkSideName, ids: readonly string[]): Promise<Map<string, LinkOtherSide>> {
    const store = sides[side];
    const records = await store.getMany(db, [...new Set(ids)]);
    const subtitleOf = await subtitles(db, store, records);
    return new Map(
      records.map((record) => [record.id, { id: record.id, title: entityTitle(store.type, record.values), subtitle: subtitleOf.get(record.id) ?? null }]),
    );
  }

  async function get(db: JournalReader, id: string): Promise<ContactOrganizationLink | undefined> {
    const [row] = await selectLinks(db).where(eq(links.id, id));
    return row && toLink(row);
  }

  // Before the link's row, as a record write holds its options.
  async function holdRole(tx: JournalTx, roleId: string | null | undefined) {
    if (roleId && !(await holdOptions(tx, lists, rolesList.slug, [roleId]))) throw new OptionGone();
  }

  async function written(tx: JournalTx, id: string | undefined): Promise<ContactOrganizationLink> {
    const link = id === undefined ? undefined : await get(tx, id);
    if (!link) throw new RecordGone(linkGone);
    return link;
  }

  return {
    sides,

    async list(db, side, recordId) {
      const { idKey, other } = linkSides[side];
      const otherKey = linkSides[other].idKey;
      const rows = (await selectLinks(db).where(eq(links[idKey], recordId))).map(toLink);
      const others = await ends(db, other, rows.map((row) => row[otherKey]));
      return sortLinks(
        rows.flatMap((row) => {
          const end = others.get(row[otherKey]);
          return end ? [{ ...row, other: end }] : [];
        }),
      );
    },

    get,

    async create(tx, link) {
      await holdRole(tx, link.roleId);
      const [row] = await tx.insert(links).values(link).returning({ id: links.id });
      if (!row) throw new Error("insert returned no link");
      const created = await written(tx, row.id);
      const contact = (await ends(tx, "contact", [created.contactId])).get(created.contactId);
      const organization = (await ends(tx, "organization", [created.organizationId])).get(created.organizationId);
      if (!contact || !organization) throw new Error("a new link's record vanished during the write");
      return { ...created, contact, organization };
    },

    async update(tx, id, patch) {
      await holdRole(tx, patch.roleId);
      await updateChanged(tx, links, id, patch);
      return written(tx, id);
    },

    async remove(tx, id) {
      const link = await written(tx, id);
      await tx.delete(links).where(eq(links.id, id));
      return link;
    },
  };
}
