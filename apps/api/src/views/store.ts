import { copy, entityTypeOf, readStoredState, type SavedView, type SavedViewDraft, type SavedViewPatch, viewGone, viewNameTaken } from "@nextrole/shared";
import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { updateChanged } from "../db/update.js";
import { Refusal, type Violations } from "../errors.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { savedViews, viewNameUnique } from "./table.js";

const nameTaken = () => new Refusal(409, viewNameTaken, { name: viewNameTaken });

const gone = () => new Refusal(404, viewGone);

const builtInKept = (how: "renamed" | "deleted") => {
  const message = copy.lists.views.builtInKept(how);
  return new Refusal(409, message, how === "renamed" ? { name: message } : undefined);
};

export const viewViolations: Violations = { [viewNameUnique]: nameTaken() };

type Row = typeof savedViews.$inferSelect;

export interface ViewStore {
  list: (db: JournalReader, entityType: string) => Promise<SavedView[]>;
  get: (db: JournalReader, id: string) => Promise<SavedView | undefined>;
  create: (tx: JournalTx, draft: SavedViewDraft) => Promise<SavedView>;
  update: (tx: JournalTx, id: string, patch: SavedViewPatch) => Promise<SavedView>;
  remove: (tx: JournalTx, id: string) => Promise<SavedView>;
}

function toView({ id, entityType, key, name, state, createdAt, updatedAt }: Row): SavedView {
  const type = entityTypeOf(entityType);
  if (!type) throw new Error(`saved view ${id} names an unknown record type`);
  return { id, entityType, key, name, state: readStoredState(state, type), createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() };
}

export function createViewStore(): ViewStore {
  async function lockRow(tx: JournalTx, id: string) {
    const [row] = await tx.select().from(savedViews).where(eq(savedViews.id, id)).for("update");
    return row;
  }

  async function checkNameFree(tx: JournalTx, entityType: string, name: string, ownId?: string) {
    const [taken] = await tx
      .select({ id: savedViews.id })
      .from(savedViews)
      .where(and(eq(savedViews.entityType, entityType), isNull(savedViews.key), sql`lower(${savedViews.name}) = lower(${name})`, ownId ? ne(savedViews.id, ownId) : undefined));
    if (taken) throw nameTaken();
  }

  return {
    async list(db, entityType) {
      const rows = await db.select().from(savedViews).where(eq(savedViews.entityType, entityType)).orderBy(asc(savedViews.id));
      return rows.map(toView);
    },

    async get(db, id) {
      const [row] = await db.select().from(savedViews).where(eq(savedViews.id, id));
      return row && toView(row);
    },

    async create(tx, draft) {
      await checkNameFree(tx, draft.entityType, draft.name);
      const [row] = await tx.insert(savedViews).values(draft).returning();
      return toView(row as Row);
    },

    async update(tx, id, patch) {
      const current = await lockRow(tx, id);
      if (!current) throw gone();
      if (current.key !== null && patch.name !== undefined && patch.name !== current.name) throw builtInKept("renamed");
      if (patch.name !== undefined && current.key === null) await checkNameFree(tx, current.entityType, patch.name, id);
      await updateChanged(tx, savedViews, id, patch);
      return toView((await lockRow(tx, id)) as Row);
    },

    async remove(tx, id) {
      const current = await lockRow(tx, id);
      if (!current) throw gone();
      if (current.key !== null) throw builtInKept("deleted");
      await tx.delete(savedViews).where(eq(savedViews.id, id));
      return toView(current);
    },
  };
}
