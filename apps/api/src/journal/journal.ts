import type { ChangeSummary, Written } from "@jobtracker/shared";
import { and, asc, count, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { changeIdSetting, errorCodes, undoChangeIdSetting, unjournaledSetting } from "./install.js";
import { changeRows, changes } from "./tables.js";

export type JournalDb = NodePgDatabase<Record<string, unknown>>;
export type JournalTx = Parameters<Parameters<JournalDb["transaction"]>[0]>[0];

export type UndoResult =
  | { ok: true; change: ChangeSummary }
  | { ok: false; reason: "not_found" | "already_undone" | "conflict"; message: string };

export interface Journal {
  record: <T>(label: string, write: (tx: JournalTx) => Promise<T>) => Promise<Written<T>>;
  undo: (changeId: string) => Promise<UndoResult>;
  undoLatest: () => Promise<UndoResult>;
}

export interface JournalOptions {
  tables: readonly PgTable[];
  retentionDays: () => Promise<number>;
}

type ChangeRow = typeof changeRows.$inferSelect;

interface RowChange {
  tableName: string;
  rowId: string;
  before: unknown;
  after: unknown;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class UndoConflict extends Error {}

// Postgres refusals that mean later data stands in the way of the undo.
const conflictCodes = new Map<string, string>([
  [errorCodes.undoOutsideChange, "Can't undo: later changes depend on it."],
  ["23503", "Can't undo: other records still point at it."],
  ["23505", "Can't undo: it would duplicate a record that exists now."],
  ["23502", "Can't undo: records have changed shape since."],
  ["23514", "Can't undo: records have changed shape since."],
]);

function pgErrorCode(error: unknown): string | undefined {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && typeof current.code === "string") return current.code;
  }
  return undefined;
}

function setLocal(tx: JournalTx, name: string, value: string) {
  return tx.execute(sql`SELECT set_config(${name}, ${value}, true)`);
}

export function withoutJournal<T>(db: JournalDb, write: (tx: JournalTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await setLocal(tx, unjournaledSetting, "on");
    return write(tx);
  });
}

function retentionStart(days: number) {
  return sql`now() - make_interval(days => ${days})`;
}

// Depth in the foreign key graph: a table ranks above every journaled table it references.
function foreignKeyRanks(tables: readonly PgTable[]): Map<string, number> {
  const ranks = new Map<string, number>();
  const rank = (table: PgTable, path: readonly PgTable[]): number => {
    const { name, foreignKeys } = getTableConfig(table);
    const known = ranks.get(name);
    if (known !== undefined) return known;
    if (path.includes(table)) throw new Error(`foreign key cycle through ${name}; undo cannot order it`);
    const parents = foreignKeys
      .map((foreignKey) => foreignKey.reference().foreignTable)
      .filter((parent) => parent !== table && tables.includes(parent));
    const value = Math.max(-1, ...parents.map((parent) => rank(parent, [...path, table]))) + 1;
    ranks.set(name, value);
    return value;
  };
  for (const table of tables) rank(table, []);
  return ranks;
}

// One net change per row: its state before the change's first write and after its last.
function netChanges(rows: readonly ChangeRow[]): RowChange[] {
  const byRow = new Map<string, RowChange>();
  for (const row of rows) {
    const key = `${row.tableName}:${row.rowId}`;
    const seen = byRow.get(key);
    if (seen) seen.after = row.after;
    else byRow.set(key, { tableName: row.tableName, rowId: row.rowId, before: row.before, after: row.after });
  }
  return [...byRow.values()];
}

export function createJournal(db: JournalDb, { tables, retentionDays }: JournalOptions): Journal {
  const tablesByName = new Map(tables.map((table) => [getTableConfig(table).name, table]));
  const ranks = foreignKeyRanks(tables);
  const rankOf = (row: RowChange) => ranks.get(row.tableName) ?? 0;

  function tableOf(row: RowChange) {
    const table = tablesByName.get(row.tableName);
    if (!table) throw new UndoConflict(`Table ${row.tableName} is no longer journaled.`);
    const stored = getTableConfig(table).columns.filter((column) => !column.generated);
    const list = (columns: typeof stored) => sql.join(columns.map((column) => sql.identifier(column.name)), sql`, `);
    return {
      name: sql.identifier(row.tableName),
      insertable: list(stored),
      updatable: list(stored.filter((column) => column.generatedIdentity?.type !== "always")),
    };
  }

  // Locks the row it checks, so no write can land between this check and the revert.
  async function isUnchangedSince(tx: JournalTx, row: RowChange): Promise<boolean> {
    const { name } = tableOf(row);
    if (row.after === null) {
      const result = await tx.execute(sql`SELECT 1 FROM ${name} WHERE id = ${row.rowId}`);
      return result.rows.length === 0;
    }
    const result = await tx.execute<{ same: boolean }>(
      sql`SELECT current IS NOT DISTINCT FROM jsonb_populate_record(NULL::${name}, ${JSON.stringify(row.after)}::jsonb) AS same
          FROM ${name} AS current WHERE current.id = ${row.rowId} FOR UPDATE`,
    );
    return result.rows[0]?.same === true;
  }

  // Restores parents before children and deletes children before parents, so every foreign key holds
  // after each statement whatever order Postgres journaled a cascade in.
  async function revert(tx: JournalTx, net: readonly RowChange[]) {
    const restored = net.filter((row) => row.before !== null && row.after === null);
    const updated = net.filter((row) => row.before !== null && row.after !== null);
    const inserted = net.filter((row) => row.before === null && row.after !== null);

    for (const row of restored.toSorted((a, b) => rankOf(a) - rankOf(b))) {
      const { name, insertable } = tableOf(row);
      await tx.execute(
        sql`INSERT INTO ${name} (${insertable}) OVERRIDING SYSTEM VALUE SELECT ${insertable} FROM jsonb_populate_record(NULL::${name}, ${JSON.stringify(row.before)}::jsonb)`,
      );
    }
    for (const row of updated) {
      const { name, updatable } = tableOf(row);
      await tx.execute(
        sql`UPDATE ${name} SET (${updatable}) = (SELECT ${updatable} FROM jsonb_populate_record(NULL::${name}, ${JSON.stringify(row.before)}::jsonb)) WHERE id = ${row.rowId}`,
      );
    }
    for (const row of inserted.toReversed().toSorted((a, b) => rankOf(b) - rankOf(a))) {
      const { name } = tableOf(row);
      await tx.execute(sql`DELETE FROM ${name} WHERE id = ${row.rowId}`);
    }
  }

  async function undoChange(tx: JournalTx, change: typeof changes.$inferSelect): Promise<UndoResult> {
    const summary = { id: change.id, label: change.label };
    if (change.undoneAt) return { ok: false, reason: "already_undone", message: `"${change.label}" was already undone.` };

    const rows = await tx.select().from(changeRows).where(eq(changeRows.changeId, change.id)).orderBy(asc(changeRows.seq));
    const net = netChanges(rows);
    for (const row of net) {
      if (!(await isUnchangedSince(tx, row))) {
        throw new UndoConflict(`Can't undo "${change.label}": something it changed was changed again since.`);
      }
    }

    await setLocal(tx, undoChangeIdSetting, change.id);
    await revert(tx, net);
    await setLocal(tx, undoChangeIdSetting, "");
    await tx.update(changes).set({ undoneAt: sql`now()` }).where(eq(changes.id, change.id));
    return { ok: true, change: summary };
  }

  async function undoWhere(
    find: (tx: JournalTx, since: SQL) => Promise<typeof changes.$inferSelect | undefined>,
    missing: string,
  ): Promise<UndoResult> {
    const since = retentionStart(await retentionDays());
    try {
      return await db.transaction(async (tx): Promise<UndoResult> => {
        const change = await find(tx, since);
        if (!change) return { ok: false, reason: "not_found", message: missing };
        return undoChange(tx, change);
      });
    } catch (error) {
      if (error instanceof UndoConflict) return { ok: false, reason: "conflict", message: error.message };
      const conflict = conflictCodes.get(pgErrorCode(error) ?? "");
      if (conflict) return { ok: false, reason: "conflict", message: conflict };
      throw error;
    }
  }

  return {
    async record(label, write) {
      const days = await retentionDays();
      return db.transaction(async (tx) => {
        const [change] = await tx.insert(changes).values({ label }).returning();
        if (!change) throw new Error("change was not created");
        await setLocal(tx, changeIdSetting, change.id);
        const data = await write(tx);
        await setLocal(tx, changeIdSetting, "");

        await tx.delete(changes).where(lt(changes.createdAt, retentionStart(days)));
        const [written] = await tx.select({ rows: count() }).from(changeRows).where(eq(changeRows.changeId, change.id));
        if (!written?.rows) {
          await tx.delete(changes).where(eq(changes.id, change.id));
          return { data, change: null };
        }
        return { data, change: { id: change.id, label: change.label } };
      });
    },

    undo(changeId): Promise<UndoResult> {
      const missing = "That change can no longer be undone.";
      if (!uuidPattern.test(changeId)) return Promise.resolve({ ok: false, reason: "not_found", message: missing });
      return undoWhere(async (tx, since) => {
        const [change] = await tx
          .select()
          .from(changes)
          .where(and(eq(changes.id, changeId), gte(changes.createdAt, since)))
          .for("update");
        return change;
      }, missing);
    },

    undoLatest(): Promise<UndoResult> {
      // SKIP LOCKED: a second Ctrl+Z while the first runs steps back to the change before it.
      return undoWhere(async (tx, since) => {
        const [change] = await tx
          .select()
          .from(changes)
          .where(and(isNull(changes.undoneAt), gte(changes.createdAt, since)))
          .orderBy(desc(changes.createdAt), desc(changes.id))
          .limit(1)
          .for("update", { skipLocked: true });
        return change;
      }, "Nothing to undo.");
    },
  };
}
