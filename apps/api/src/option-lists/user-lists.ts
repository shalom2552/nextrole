import {
  copy,
  entityTypeOf,
  entityTypes,
  listTitleTaken,
  type UserOptionList,
  type UserOptionListDraft,
  type UserOptionListPatch,
  userListDefinition,
} from "@nextrole/shared";
import { asc, eq, sql } from "drizzle-orm";
import { readDefinitions } from "../custom-fields/store.js";
import { updateChanged } from "../db/update.js";
import { Refusal } from "../errors.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { createOptionListStore, listGone, type OptionListStore, type StoreContext } from "./store.js";
import { userListOptions, userLists } from "./user-tables.js";

export interface UserListStore {
  all: (db: JournalReader) => Promise<UserOptionList[]>;
  get: (db: JournalReader, id: string) => Promise<UserOptionList | undefined>;
  byTitle: (db: JournalReader, title: string) => Promise<UserOptionList | undefined>;
  hold: (tx: JournalTx, id: string) => Promise<UserOptionList | undefined>;
  options: (list: UserOptionList) => OptionListStore;
  create: (tx: JournalTx, draft: UserOptionListDraft, errorKey?: string) => Promise<UserOptionList>;
  update: (tx: JournalTx, id: string, patch: UserOptionListPatch) => Promise<UserOptionList>;
  remove: (tx: JournalTx, id: string) => Promise<UserOptionList>;
}

const gone = () => new Refusal(404, listGone);

export const titleTaken = (errorKey = "title") => new Refusal(409, listTitleTaken, { [errorKey]: listTitleTaken });

const toList = ({ id, title, colored }: typeof userLists.$inferSelect): UserOptionList => ({ id, title, colored });

export function createUserListStore(context: StoreContext): UserListStore {
  async function lockRow(tx: JournalTx, id: string, strength: "key share" | "update") {
    const [row] = await tx.select().from(userLists).where(eq(userLists.id, id)).for(strength);
    return row && toList(row);
  }

  async function byTitle(db: JournalReader, title: string) {
    const [row] = await db.select().from(userLists).where(sql`lower(${userLists.title}) = lower(${title})`);
    return row && toList(row);
  }

  async function checkTitleFree(tx: JournalTx, title: string, errorKey: string, ownId?: string) {
    const taken = await byTitle(tx, title);
    if (taken && taken.id !== ownId) throw titleTaken(errorKey);
  }

  return {
    async all(db) {
      return (await db.select().from(userLists).orderBy(sql`lower(${userLists.title})`, asc(userLists.id))).map(toList);
    },

    async get(db, id) {
      const [row] = await db.select().from(userLists).where(eq(userLists.id, id));
      return row && toList(row);
    },

    byTitle,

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

    async create(tx, draft, errorKey = "title") {
      await checkTitleFree(tx, draft.title, errorKey);
      const [row] = await tx.insert(userLists).values(draft).returning();
      return toList(row as typeof userLists.$inferSelect);
    },

    async update(tx, id, patch) {
      const current = await lockRow(tx, id, "update");
      if (!current) throw gone();
      if (patch.title !== undefined) await checkTitleFree(tx, patch.title, "title", id);
      await updateChanged(tx, userLists, id, patch);
      return (await lockRow(tx, id, "update")) as UserOptionList;
    },

    async remove(tx, id) {
      const list = await lockRow(tx, id, "update");
      if (!list) throw gone();
      const rank = (slug: string) => entityTypes.findIndex((type) => type.slug === slug);
      const users = (await readDefinitions(tx))
        .filter((field) => field.kind === "list" && field.list === id)
        .sort((a, b) => rank(a.entityType) - rank(b.entityType));
      if (users.length > 0) {
        const names = users.map((field) => {
          const type = entityTypeOf(field.entityType);
          return type ? copy.server.optionLists.fieldOfType(field.label, type.labels) : field.label;
        });
        throw new Refusal(409, copy.server.optionLists.listInUseError(list.title, names));
      }
      await tx.delete(userLists).where(eq(userLists.id, id));
      return list;
    },
  };
}
