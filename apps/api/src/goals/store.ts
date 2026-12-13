import { copy, goalNameTaken, type HandGoal, type HandGoalCount, type HandGoalDraft, type HandGoalPatch, handGoalNumber } from "@nextrole/shared";
import { and, asc, count, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import { updateChanged } from "../db/update.js";
import { Refusal } from "../errors.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { goalNameUnique, goalTicks, goals } from "./table.js";

export const goalNameViolations = { [goalNameUnique]: new Refusal(409, goalNameTaken, { name: goalNameTaken }) };

const gone = () => new Refusal(404, copy.server.goals.goneError);

const toGoal = ({ id, name, number, on }: typeof goals.$inferSelect): HandGoal => ({ id, name, number, on });

export interface HandGoalStore {
  all: (db: JournalReader) => Promise<HandGoal[]>;
  get: (db: JournalReader, id: string) => Promise<HandGoal>;
  counted: (db: JournalReader, start: Date, end: Date, at: Date) => Promise<HandGoalCount[]>;
  create: (tx: JournalTx, draft: HandGoalDraft) => Promise<HandGoal>;
  update: (tx: JournalTx, id: string, patch: HandGoalPatch) => Promise<HandGoal>;
  remove: (tx: JournalTx, id: string) => Promise<HandGoal>;
  tick: (tx: JournalTx, id: string, at: Date) => Promise<HandGoal>;
  untick: (tx: JournalTx, id: string, start: Date, end: Date, at: Date) => Promise<HandGoal>;
}

export function createHandGoalStore(): HandGoalStore {
  async function lockRow(tx: JournalTx, id: string, strength: "key share" | "update") {
    const [row] = await tx.select().from(goals).where(eq(goals.id, id)).for(strength);
    if (!row) throw gone();
    return toGoal(row);
  }

  return {
    async all(db) {
      return (await db.select().from(goals).orderBy(asc(goals.createdAt), asc(goals.id))).map(toGoal);
    },

    async get(db, id) {
      const [row] = await db.select().from(goals).where(eq(goals.id, id));
      if (!row) throw gone();
      return toGoal(row);
    },

    async counted(db, start, end, at) {
      const ticks = db
        .select({ n: count() })
        .from(goalTicks)
        .where(and(eq(goalTicks.goalId, goals.id), gte(goalTicks.createdAt, start), lt(goalTicks.createdAt, end), lte(goalTicks.createdAt, at)));
      const rows = await db
        .select({ goal: goals, count: sql<number>`(${ticks})`.mapWith(Number) })
        .from(goals)
        .orderBy(asc(goals.createdAt), asc(goals.id));
      return rows.map((row) => ({ ...toGoal(row.goal), count: row.count }));
    },

    async create(tx, draft) {
      const [row] = await tx
        .insert(goals)
        .values({ ...draft, number: handGoalNumber(draft.name).default })
        .returning();
      return toGoal(row as typeof goals.$inferSelect);
    },

    async update(tx, id, patch) {
      await lockRow(tx, id, "update");
      await updateChanged(tx, goals, id, patch);
      return lockRow(tx, id, "update");
    },

    async remove(tx, id) {
      const goal = await lockRow(tx, id, "update");
      await tx.delete(goals).where(eq(goals.id, id));
      return goal;
    },

    async tick(tx, id, at) {
      const goal = await lockRow(tx, id, "key share");
      await tx.insert(goalTicks).values({ goalId: id, createdAt: at });
      return goal;
    },

    async untick(tx, id, start, end, at) {
      const goal = await lockRow(tx, id, "key share");
      const [newest] = await tx
        .select({ id: goalTicks.id })
        .from(goalTicks)
        .where(and(eq(goalTicks.goalId, id), gte(goalTicks.createdAt, start), lt(goalTicks.createdAt, end), lte(goalTicks.createdAt, at)))
        .orderBy(desc(goalTicks.createdAt), desc(goalTicks.id))
        .limit(1)
        .for("update");
      if (!newest) throw new Refusal(409, copy.server.goals.noneThisWeekError);
      await tx.delete(goalTicks).where(eq(goalTicks.id, newest.id));
      return goal;
    },
  };
}
