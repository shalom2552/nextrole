import {
  type ContactOrganizationLink,
  type ContactOrganizationLinkRow,
  type EntityRecord,
  entityTitle,
  type FieldOfKind,
  type LinkFields,
  type LinkPatch,
  type LinkSideName,
  linkSides,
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

type NewLink = Pick<ContactOrganizationLink, "contactId" | "organizationId"> & LinkFields;

export interface ContactOrganizationLinkStore {
  sides: Record<LinkSideName, EntityStore>;
  list: (db: JournalDb, side: LinkSideName, recordId: string) => Promise<ContactOrganizationLinkRow[]>;
  get: (db: JournalDb, id: string) => Promise<ContactOrganizationLink | undefined>;
  create: (tx: JournalTx, link: NewLink) => Promise<ContactOrganizationLink>;
  update: (tx: JournalTx, id: string, patch: LinkPatch) => Promise<ContactOrganizationLink>;
  remove: (tx: JournalTx, id: string) => Promise<ContactOrganizationLink>;
}

const columns = { id: links.id, contactId: links.contactId, organizationId: links.organizationId, roleId: links.roleId, roleName: roles.name };

const selectLinks = (db: JournalReader) => db.select(columns).from(links).leftJoin(roles, eq(links.roleId, roles.id));

function toLink({ roleId, roleName, ...link }: { id: string; contactId: string; organizationId: string; roleId: string | null; roleName: string | null }) {
  return { ...link, role: roleId !== null && roleName !== null ? { id: roleId, name: roleName } : null };
}

export function createContactOrganizationLinkStore(sides: Record<LinkSideName, EntityStore>, { lists }: ListsContext): ContactOrganizationLinkStore {
  async function optionNames(db: JournalReader, field: FieldOfKind<"singleOption" | "multiOption">, ids: readonly string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const { table: options, scope } = optionSource(lists, field.list);
    const rows = await db
      .select({ name: options.name })
      .from(options)
      .where(and(inArray(options.id, [...ids]), scope))
      .orderBy(asc(options.position), asc(options.name));
    return rows.map((row) => row.name as string);
  }

  async function subtitle(db: JournalReader, store: EntityStore, record: EntityRecord): Promise<string | null> {
    const found = recordSubtitle(store.type, record.values);
    if (!found) return null;
    const { field, value } = found;
    if (field.kind === "singleOption") return (await optionNames(db, field, [value as string]))[0] ?? null;
    if (field.kind === "multiOption") return (await optionNames(db, field, value as string[])).join(", ") || null;
    return typeof value === "string" || typeof value === "number" ? String(value) : null;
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
    if (!link) throw new RecordGone();
    return link;
  }

  return {
    sides,

    async list(db, side, recordId) {
      const { idKey, other } = linkSides[side];
      const otherKey = linkSides[other].idKey;
      const rows = (await selectLinks(db).where(eq(links[idKey], recordId))).map(toLink);
      const store = sides[other];
      const others = new Map((await store.getMany(db, [...new Set(rows.map((row) => row[otherKey]))])).map((record) => [record.id, record]));
      const withOther: ContactOrganizationLinkRow[] = [];
      for (const row of rows) {
        const record = others.get(row[otherKey]);
        if (!record) continue;
        withOther.push({ ...row, other: { id: record.id, title: entityTitle(store.type, record.values), subtitle: await subtitle(db, store, record) } });
      }
      return sortLinks(withOther);
    },

    get,

    async create(tx, link) {
      await holdRole(tx, link.roleId);
      const [row] = await tx.insert(links).values(link).returning({ id: links.id });
      if (!row) throw new Error("insert returned no link");
      return written(tx, row.id);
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
