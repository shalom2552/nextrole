import {
  entityTypes,
  listTitleTaken,
  type UserOptionList,
  type UserOptionListDraft,
  type UserOptionListPatch,
  userListDefinition,
} from "@jobtracker/shared";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { readDefinitions } from "../custom-fields/store.js";
import type { References } from "../db/references.js";
import type { EntityRegistration } from "../entities/store.js";
import type { JournalDb, JournalTx } from "../journal/journal.js";
import { createOptionListStore, OptionListRefusal, type OptionListStore, type OptionTable } from "./store.js";
import { userListOptions, userLists } from "./user-tables.js";

type Db = JournalDb | JournalTx;

export interface UserListStore {
  all: (db: Db) => Promise<UserOptionList[]>;
  get: (db: Db, id: string) => Promise<UserOptionList | undefined>;
  // Holds the list until the transaction ends so it is not deleted under a field or option write; undefined when gone.
  hold: (tx: JournalTx, id: string) => Promise<UserOptionList | undefined>;
  options: (list: UserOptionList) => OptionListStore;
  create: (tx: JournalTx, draft: UserOptionListDraft) => Promise<UserOptionList>;
  update: (tx: JournalTx, id: string, patch: UserOptionListPatch) => Promise<UserOptionList>;
  // Refused while a field uses the list.
  remove: (tx: JournalTx, id: string) => Promise<UserOptionList>;
}

interface StoreContext {
  palette: OptionTable;
  references: References;
  entities: readonly EntityRegistration[];
}

const gone = () => new OptionListRefusal(404, "This list was deleted. Reload the page.");

const toList = ({ id, title, colored }: typeof userLists.$inferSelect): UserOptionList => ({ id, title, colored });

export function createUserListStore(context: StoreContext): UserListStore {
  async function lockRow(tx: JournalTx, id: string, strength: "key share" | "update") {
    const [row] = await tx.select().from(userLists).where(eq(userLists.id, id)).for(strength);
    return row && toList(row);
  }

  async function checkTitleFree(tx: JournalTx, title: string, ownId?: string) {
    const [taken] = await tx
      .select({ id: userLists.id })
      .from(userLists)
      .where(and(sql`lower(${userLists.title}) = lower(${title})`, ownId ? ne(userLists.id, ownId) : undefined));
    if (taken) throw new OptionListRefusal(409, listTitleTaken);
  }

  return {
    async all(db) {
      return (await db.select().from(userLists).orderBy(sql`lower(${userLists.title})`, asc(userLists.id))).map(toList);
    },

    async get(db, id) {
      const [row] = await db.select().from(userLists).where(eq(userLists.id, id));
      return row && toList(row);
    },

    hold: (tx, id) => lockRow(tx, id, "key share"),

    options(list) {
      return createOptionListStore(
        {
          definition: userListDefinition(list),
          table: userListOptions,
          scope: {
            column: userListOptions.listId,
            id: list.id,
            values: { listId: list.id },
            hold: async (tx) => (await lockRow(tx, list.id, "key share")) !== undefined,
          },
        },
        context,
      );
    },

    async create(tx, draft) {
      await checkTitleFree(tx, draft.title);
      const [row] = await tx.insert(userLists).values(draft).returning();
      return toList(row as typeof userLists.$inferSelect);
    },

    async update(tx, id, patch) {
      const current = await lockRow(tx, id, "update");
      if (!current) throw gone();
      if (Object.keys(patch).length === 0) return current;
      if (patch.title !== undefined) await checkTitleFree(tx, patch.title, id);
      const [row] = await tx.update(userLists).set(patch).where(eq(userLists.id, id)).returning();
      return toList(row as typeof userLists.$inferSelect);
    },

    async remove(tx, id) {
      // The list first, then a fresh read of the fields: a field that took the list while this waited is seen.
      const list = await lockRow(tx, id, "update");
      if (!list) throw gone();
      const rank = (slug: string) => entityTypes.findIndex((type) => type.slug === slug);
      const users = (await readDefinitions(tx))
        .filter((field) => field.kind === "list" && field.list === id)
        .sort((a, b) => rank(a.entityType) - rank(b.entityType));
      if (users.length > 0) {
        const names = users.map((field) => {
          const type = entityTypes.find((candidate) => candidate.slug === field.entityType);
          return type ? `${field.label} (${type.labels.plural})` : field.label;
        });
        throw new OptionListRefusal(409, `Couldn’t delete “${list.title}”: used by ${names.join(", ")}.`);
      }
      await tx.delete(userLists).where(eq(userLists.id, id));
      return list;
    },
  };
}
