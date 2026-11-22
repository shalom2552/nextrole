import { type ChangeSummary, copy, isUuid, moveLabel, type Written } from "@nextrole/shared";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, max, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import { type Violations, violationOf } from "../errors.js";
import { inBatches } from "../db/batches.js";
import { compareKeys, type LockRank } from "../db/lock-order.js";
import { changeIdSetting, errorCodes, undoChangeIdSetting, unjournaledSetting } from "./install.js";
import { changeRows, changes } from "./tables.js";

export type JournalDb = NodePgDatabase<Record<string, unknown>>;
export type JournalTx = Parameters<Parameters<JournalDb["transaction"]>[0]>[0];
export type JournalReader = JournalDb | JournalTx;

export type UndoResult =
  | { ok: true; change: ChangeSummary }
  | { ok: false; reason: "not_found" | "already_undone" | "conflict"; message: string };

export interface Journal {
  record: <T>(label: string | ((tx: JournalTx, data: T) => Promise<string>), write: (tx: JournalTx) => Promise<T>) => Promise<Written<T>>;
  undo: (changeId: string) => Promise<UndoResult>;
  undoLatest: () => Promise<UndoResult>;
  redoLatest: () => Promise<UndoResult>;
}

const retentionHours = 24;

const rowLookupsPerWrite = 1_000_000;
const rowsPerWrite = (changeRows: number) => Math.max(1, Math.min(1_000, Math.floor(rowLookupsPerWrite / changeRows)));

export type NamedRows = (
  db: JournalReader,
  rows: readonly { tableName: string; rowId: string; state: Record<string, unknown> | null }[],
) => Promise<{ tableName: string; ids: string[] }[]>;

export interface JournalOptions {
  tables: readonly PgTable[];
  named?: NamedRows;
  lockRank?: LockRank;
  violations?: Violations;
}

type ChangeRow = typeof changeRows.$inferSelect;

interface RowChange {
  tableName: string;
  rowId: string;
  before: unknown;
  after: unknown;
}

type Side = "before" | "after";
const opposite = { before: "after", after: "before" } as const satisfies Record<Side, Side>;

class UndoConflict extends Error {}

const { reasons } = copy.changes.undo;

const conflictReasons = new Map<string, string>([
  [errorCodes.undoOutsideChange, reasons.laterChanges],
  [pgErrors.foreignKeyViolation, reasons.stillPointedAt],
  [pgErrors.uniqueViolation, reasons.wouldDuplicate],
  [pgErrors.notNullViolation, reasons.changedShape],
  [pgErrors.checkViolation, reasons.changedShape],
]);

function setLocal(tx: JournalTx, name: string, value: string) {
  return tx.execute(sql`SELECT set_config(${name}, ${value}, true)`);
}

export function withoutJournal<T>(db: JournalDb, write: (tx: JournalTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await setLocal(tx, unjournaledSetting, "on");
    return write(tx);
  });
}

function retentionStart() {
  return sql`now() - make_interval(hours => ${retentionHours})`;
}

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

export function createJournal(db: JournalDb, { tables, named, lockRank = () => 0, violations = {} }: JournalOptions): Journal {
  const tablesByName = new Map(tables.map((table) => [getTableConfig(table).name, table]));
  const ranks = foreignKeyRanks(tables);
  const rankOf = (row: RowChange) => ranks.get(row.tableName) ?? 0;

  function tableOf(tableName: string) {
    const table = tablesByName.get(tableName);
    if (!table) throw new UndoConflict(reasons.notKept);
    const { columns, indexes } = getTableConfig(table);
    const stored = columns.filter((column) => !column.generated);
    const list = (columns: typeof stored) => sql.join(columns.map((column) => sql.identifier(column.name)), sql`, `);
    return {
      name: sql.identifier(tableName),
      insertable: list(stored),
      updatable: list(stored.filter((column) => column.generatedIdentity?.type !== "always")),
      hasUniqueIndex: indexes.some((index) => index.config.unique),
    };
  }

  const values = (ids: readonly string[]) => sql.join(ids.map((id) => sql`${id}`), sql`, `);
  const statesById = (rows: readonly RowChange[], side: Side) => JSON.stringify(Object.fromEntries(rows.map((row) => [row.rowId, row[side]])));

  async function areStill(tx: JournalTx, tableName: string, rows: readonly RowChange[], side: Side): Promise<boolean> {
    const { name } = tableOf(tableName);
    const gone = rows.filter((row) => row[side] === null);
    const kept = rows.filter((row) => row[side] !== null);
    if (gone.length > 0) {
      const found = await inBatches(
        gone.map((row) => row.rowId),
        1,
        async (batch) => (await tx.execute(sql`SELECT 1 FROM ${name} WHERE id IN (${values(batch)})`)).rows,
      );
      if (found.length > 0) return false;
    }
    if (kept.length === 0) return true;
    const result = await tx.execute<{ same: boolean }>(
      sql`SELECT current IS NOT DISTINCT FROM jsonb_populate_record(NULL::${name}, want.state) AS same
          FROM ${name} AS current JOIN jsonb_each(${statesById(kept, side)}::jsonb) AS want(id, state) ON current.id = want.id::uuid
          ORDER BY current.id FOR UPDATE OF current`,
    );
    return result.rows.length === kept.length && result.rows.every((row) => row.same === true);
  }

  async function lockRows(tx: JournalTx, net: readonly RowChange[], to: Side) {
    const own = new Set(net.map((row) => `${row.tableName}:${row.rowId}`));
    const held = new Map<string, { tableName: string; column: string; id: string }>();
    const hold = (table: PgTable, column: string, id: unknown) => {
      const tableName = getTableConfig(table).name;
      if (typeof id !== "string" || own.has(`${tableName}:${id}`)) return;
      held.set(`${tableName}.${column}:${id}`, { tableName, column, id });
    };
    for (const row of net) {
      const state = row[to];
      const table = tablesByName.get(row.tableName);
      if (state === null || typeof state !== "object" || !table) continue;
      for (const foreignKey of getTableConfig(table).foreignKeys) {
        const { columns, foreignTable, foreignColumns } = foreignKey.reference();
        const [column] = columns;
        const [target] = foreignColumns;
        if (columns.length !== 1 || !column || !target) continue;
        hold(foreignTable, target.name, (state as Record<string, unknown>)[column.name]);
      }
    }
    const states = net.map((row) => ({ tableName: row.tableName, rowId: row.rowId, state: row[to] as Record<string, unknown> | null }));
    for (const { tableName, ids } of (await named?.(tx, states)) ?? []) {
      const target = tablesByName.get(tableName);
      if (target) for (const id of ids) hold(target, "id", id);
    }

    const locks = [
      ...[...held.values()].map((target) => ({ ...target, rank: lockRank(target.tableName, true), row: undefined })),
      ...net.map((row) => ({ tableName: row.tableName, column: "id", id: row.rowId, rank: lockRank(row.tableName, false), row })),
    ].toSorted((a, b) => a.rank - b.rank || compareKeys(a.tableName, b.tableName) || compareKeys(a.id, b.id));
    const runs: (typeof locks)[] = [];
    for (const lock of locks) {
      const last = runs.at(-1)?.[0];
      if (last && last.tableName === lock.tableName && last.column === lock.column && !last.row === !lock.row) runs.at(-1)?.push(lock);
      else runs.push([lock]);
    }
    for (const run of runs) {
      const [{ tableName, column, row }] = run as [(typeof locks)[number]];
      if (row) {
        const rows = run.map((lock) => lock.row as RowChange);
        if (!(await areStill(tx, tableName, rows, opposite[to]))) throw new UndoConflict(reasons.changedAgain);
        continue;
      }
      const target = sql.identifier(column);
      const found = await inBatches(
        run.map((lock) => lock.id),
        1,
        async (batch) =>
          (await tx.execute(sql`SELECT 1 FROM ${sql.identifier(tableName)} WHERE ${target} IN (${values(batch)}) ORDER BY ${target} FOR KEY SHARE`)).rows,
      );
      if (found.length !== run.length) throw new UndoConflict(reasons.pointedAtGone);
    }
  }

  function byTable(rows: readonly RowChange[]): RowChange[][] {
    const groups = new Map<string, RowChange[]>();
    for (const row of rows) {
      const group = groups.get(row.tableName);
      if (group) group.push(row);
      else groups.set(row.tableName, [row]);
    }
    return [...groups.values()];
  }

  function byRankAndTable(rows: readonly RowChange[], descending: boolean): RowChange[][] {
    const ranked = new Map<number, RowChange[]>();
    for (const row of rows) {
      const group = ranked.get(rankOf(row));
      if (group) group.push(row);
      else ranked.set(rankOf(row), [row]);
    }
    return [...ranked.keys()].toSorted((a, b) => (descending ? b - a : a - b)).flatMap((rank) => byTable(ranked.get(rank) ?? []));
  }

  async function writeRows(tx: JournalTx, net: readonly RowChange[], to: Side) {
    const from = opposite[to];
    const inserted = net.filter((row) => row[to] !== null && row[from] === null);
    const updated = net.filter((row) => row[to] !== null && row[from] !== null);
    const deleted = net.filter((row) => row[to] === null && row[from] !== null);
    const most = rowsPerWrite(net.length);

    for (const rows of byRankAndTable(inserted, false)) {
      const { name, insertable } = tableOf((rows[0] as RowChange).tableName);
      const states = rows.map((row) => row[to]);
      await inBatches(
        states,
        1,
        async (batch) => {
          await tx.execute(
            sql`INSERT INTO ${name} (${insertable}) OVERRIDING SYSTEM VALUE SELECT ${insertable} FROM jsonb_populate_recordset(NULL::${name}, ${JSON.stringify(batch)}::jsonb)`,
          );
        },
        most,
      );
    }
    for (const rows of byTable(updated)) {
      const { name, updatable, hasUniqueIndex } = tableOf((rows[0] as RowChange).tableName);
      await inBatches(
        rows,
        1,
        async (batch) => {
          await tx.execute(
            sql`UPDATE ${name} AS current SET (${updatable}) = (SELECT ${updatable} FROM jsonb_populate_record(NULL::${name}, want.state))
                FROM jsonb_each(${statesById(batch, to)}::jsonb) AS want(id, state) WHERE current.id = want.id::uuid`,
          );
        },
        hasUniqueIndex ? 1 : most,
      );
    }
    for (const rows of byRankAndTable(deleted.toReversed(), true)) {
      const { name } = tableOf((rows[0] as RowChange).tableName);
      await inBatches(
        rows.map((row) => row.rowId),
        1,
        async (batch) => {
          await tx.execute(sql`DELETE FROM ${name} WHERE id IN (${values(batch)})`);
        },
        most,
      );
    }
  }

  async function moveChange(tx: JournalTx, change: typeof changes.$inferSelect, to: Side): Promise<UndoResult> {
    const summary = { id: change.id, label: change.label };
    if (to === "before" && change.undoneAt) {
      return { ok: false, reason: "already_undone", message: moveLabel.alreadyUndone(change.label) };
    }

    const rows = await tx.select().from(changeRows).where(eq(changeRows.changeId, change.id)).orderBy(asc(changeRows.seq));
    const net = netChanges(rows);
    await lockRows(tx, net, to);

    await setLocal(tx, undoChangeIdSetting, change.id);
    await writeRows(tx, net, to);
    await setLocal(tx, undoChangeIdSetting, "");
    await tx
      .update(changes)
      .set({ undoneAt: to === "before" ? sql`now()` : null })
      .where(eq(changes.id, change.id));
    return { ok: true, change: summary };
  }

  async function moveWhere(
    find: (tx: JournalTx, since: SQL) => Promise<typeof changes.$inferSelect | undefined>,
    missing: string,
    to: Side,
  ): Promise<UndoResult> {
    const since = retentionStart();
    let label = "";
    try {
      return await db.transaction(async (tx): Promise<UndoResult> => {
        const change = await find(tx, since);
        if (!change) return { ok: false, reason: "not_found", message: missing };
        label = change.label;
        return moveChange(tx, change, to);
      });
    } catch (error) {
      const reason =
        error instanceof UndoConflict
          ? error.message
          : (violationOf(violations, error)?.message ?? conflictReasons.get(pgErrorCode(error) ?? ""));
      if (reason) return { ok: false, reason: "conflict", message: moveLabel.refused(to === "before" ? "undo" : "redo", label, reason) };
      throw error;
    }
  }

  return {
    async record(label, write) {
      return db.transaction(async (tx) => {
        const [change] = await tx
          .insert(changes)
          .values({ label: typeof label === "string" ? label : "" })
          .returning();
        if (!change) throw new Error("change was not created");
        await setLocal(tx, changeIdSetting, change.id);
        const data = await write(tx);
        await setLocal(tx, changeIdSetting, "");
        const text = typeof label === "string" ? label : await label(tx, data);
        if (text !== change.label) await tx.update(changes).set({ label: text }).where(eq(changes.id, change.id));

        const expired = tx.select({ id: changes.id }).from(changes).where(lt(changes.createdAt, retentionStart())).for("update", { skipLocked: true });
        await tx.delete(changes).where(inArray(changes.id, expired));
        const [written] = await tx.select({ rows: count() }).from(changeRows).where(eq(changeRows.changeId, change.id));
        if (!written?.rows) {
          await tx.delete(changes).where(eq(changes.id, change.id));
          return { data, change: null };
        }
        return { data, change: { id: change.id, label: text } };
      });
    },

    undo(changeId): Promise<UndoResult> {
      const missing = copy.changes.undo.goneError;
      if (!isUuid(changeId)) return Promise.resolve({ ok: false, reason: "not_found", message: missing });
      return moveWhere(
        async (tx, since) => {
          const [change] = await tx
            .select()
            .from(changes)
            .where(and(eq(changes.id, changeId), gte(changes.createdAt, since)))
            .for("update");
          return change;
        },
        missing,
        "before",
      );
    },

    undoLatest(): Promise<UndoResult> {
      return moveWhere(
        async (tx, since) => {
          const [change] = await tx
            .select()
            .from(changes)
            .where(and(isNull(changes.undoneAt), gte(changes.createdAt, since)))
            .orderBy(desc(changes.createdAt), desc(changes.id))
            .limit(1)
            .for("update", { skipLocked: true });
          return change;
        },
        copy.changes.undo.nothingToUndoError,
        "before",
      );
    },

    redoLatest(): Promise<UndoResult> {
      return moveWhere(
        async (tx, since) => {
          const newest = tx.select({ at: max(changes.createdAt) }).from(changes);
          const [change] = await tx
            .select()
            .from(changes)
            .where(and(gt(changes.undoneAt, sql`(${newest})`), gte(changes.createdAt, since)))
            .orderBy(desc(changes.undoneAt), desc(changes.id))
            .limit(1)
            .for("update", { skipLocked: true });
          return change;
        },
        copy.changes.undo.nothingToRedoError,
        "after",
      );
    },
  };
}
